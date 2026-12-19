import type { VisualSolution } from "./ai/visual-solver";
import type { compare } from "./sources";

export type Result = {
  canPromote?: boolean;
  solution: VisualSolution;
  report: {
    archive?: { files: number; questions: number };
    read: number;
    skipped: number;
    library: number | null;
    bank: number;
    matches: ReturnType<typeof compare>;
    method?: "verified" | "consensus" | "reference" | "review";
    verifiedBy: string;
    diagram?: string;
  };
};
export type Message = { role: "user" | "assistant"; content: string };
export type Saved = {
  messages?: Message[];
  id: number;
  question: string;
  result: Result;
  file?: File;
};
export type Entry = Pick<Saved, "id" | "question"> & {
  pinned?: boolean;
  updated?: number;
  category?: string;
  preview?: string;
  image?: boolean;
  count?: number;
};

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("kangaroo-solutions", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("solutions", { keyPath: "id", autoIncrement: true });
      db.createObjectStore("titles", { keyPath: "id" });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

// Store the compressed File as a Blob and commit its title in the same transaction.
export async function saveSolution(
  question: string,
  result: Result,
  file: File | undefined,
  signal: AbortSignal,
) {
  const db = await open();
  try {
    signal.throwIfAborted();
    const tx = db.transaction(["solutions", "titles"], "readwrite");
    const stop = () => {
      try {
        tx.abort();
      } catch {}
    };
    signal.addEventListener("abort", stop, { once: true });
    try {
      return await new Promise<Entry>((resolve, reject) => {
        const add = tx
          .objectStore("solutions")
          .add({ question, result: { ...result, canPromote: false }, file });
        const entry = {
          question: question.slice(0, 140),
          updated: Date.now(),
          image: !!file,
          category: result.solution.category,
        };
        add.onsuccess = () =>
          tx.objectStore("titles").add({ id: add.result, ...entry });
        tx.oncomplete = () => resolve({ id: Number(add.result), ...entry });
        tx.onabort = () => reject(tx.error ?? new Error("Cancelled"));
      });
    } finally {
      signal.removeEventListener("abort", stop);
    }
  } finally {
    db.close();
  }
}
async function read<T>(
  store: string,
  query: (objectStore: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = query(db.transaction(store).objectStore(store));
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
  } finally {
    db.close();
  }
}
export const savedList = () =>
  read<Entry[]>("titles", (s) => s.getAll()).then((rows) =>
    rows.sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0) || b.id - a.id),
  );

export async function changeConversation(
  id: number,
  action: "pin" | "unpin" | "delete",
) {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["titles", "solutions"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Missing conversation"));
      const titles = tx.objectStore("titles");
      if (action === "delete") {
        titles.delete(id);
        tx.objectStore("solutions").delete(id);
        return;
      }
      const read = titles.get(id);
      read.onsuccess = () => {
        if (!read.result) {
          tx.abort();
          return;
        }
        titles.put({ ...read.result, pinned: action === "pin" });
      };
    });
  } finally {
    db.close();
  }
}

export async function saveMessages(
  id: number,
  messages: Message[],
  signal: AbortSignal,
) {
  const db = await open();
  try {
    signal.throwIfAborted();
    const tx = db.transaction(["solutions", "titles"], "readwrite");
    const stop = () => tx.abort();
    signal.addEventListener("abort", stop, { once: true });
    try {
      return await new Promise<Entry>((resolve, reject) => {
        const store = tx.objectStore("solutions");
        const read = store.get(id);
        let entry: Entry;
        read.onsuccess = () => {
          const saved: Saved = read.result;
          if (!saved) {
            tx.abort();
            return;
          }
          store.put({ ...saved, messages });
          entry = {
            id,
            question: saved.question.slice(0, 140),
            updated: Date.now(),
            image: !!saved.file,
            category: saved.result.solution.category,
            preview: messages.at(-2)?.content.slice(0, 100),
            count: messages.length / 2,
          };
          const titles = tx.objectStore("titles");
          const previous = titles.get(id);
          previous.onsuccess = () => {
            entry.pinned = previous.result?.pinned;
            titles.put(entry);
          };
        };
        tx.oncomplete = () => resolve(entry);
        tx.onabort = () => reject(tx.error ?? new Error("Cancelled"));
      });
    } finally {
      signal.removeEventListener("abort", stop);
    }
  } finally {
    db.close();
  }
}
export const readSolution = (id: number) =>
  read<Saved | undefined>("solutions", (s) => s.get(id));
