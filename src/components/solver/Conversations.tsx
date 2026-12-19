"use client";
import { useState, useRef } from "react";
import {
  ChevronLeft,
  History,
  Image as ImageIcon,
  MessageSquareText,
  Search,
  X,
} from "lucide-react";
import type { Entry } from "@/lib/solver-history";

const clock = new Intl.DateTimeFormat("ar-SA", {
  hour: "numeric",
  minute: "2-digit",
});
const date = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
  day: "numeric",
  month: "short",
});
const clean = (text: string) =>
  text
    .replace(/[ـً-ْ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .toLowerCase();
function group(time?: number) {
  if (!time) return "أقدم";
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  if (time >= day.getTime()) return "اليوم";
  if (time >= day.setDate(day.getDate() - 1)) return "أمس";
  if (time >= day.setDate(day.getDate() - 6)) return "آخر ٧ أيام";
  return "أقدم";
}
export default function Conversations({
  rows,
  current,
  busy,
  reopen,
}: {
  rows: Entry[];
  current?: number;
  busy: boolean;
  reopen: (id: number) => void;
}) {
  const [term, setTerm] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const items = rows.filter((row) =>
    clean([row.question, row.category, row.preview, row.id].join(" ")).includes(
      clean(term.trim()),
    ),
  );
  const list = (mobile: boolean) => (
    <>
      <div className="threadHeading">
        <History size={20} />
        المحادثات السابقة<span>{rows.length}</span>
        {mobile && (
          <button
            aria-label="إغلاق المحادثات"
            onClick={() => modal.current?.close()}
          >
            <X size={20} />
          </button>
        )}
      </div>
      <label className="threadSearch">
        <Search size={16} />
        <input
          type="search"
          placeholder="ابحث في المحادثات"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </label>
      <div className="threadList">
        {!items.length && <p role="status">لا توجد محادثات مطابقة</p>}
        {items.map((item, i) => {
          const label = group(item.updated);
          return (
            <div key={item.id}>
              {(!i || label !== group(items[i - 1].updated)) && (
                <h3>{label}</h3>
              )}
              <button
                className="threadRow"
                disabled={busy}
                aria-current={current === item.id ? "page" : undefined}
                onClick={() => {
                  modal.current?.close();
                  reopen(item.id);
                }}
              >
                <span className="threadMeta">
                  {item.image ? (
                    <ImageIcon size={15} />
                  ) : (
                    <MessageSquareText size={15} />
                  )}
                  {item.category || "مسألة"}
                  <small>
                    {item.updated
                      ? (label === "اليوم" ? clock : date).format(item.updated)
                      : "#" + item.id}
                  </small>
                </span>
                <span className="threadTitle" dir="auto">
                  {item.question}
                </span>
                {item.preview && (
                  <span className="threadPreview" dir="auto">
                    {item.preview}
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>
      <footer>محفوظة في هذا المتصفح</footer>
    </>
  );
  return (
    <>
      <aside className="threadPanel" aria-label="المحادثات السابقة">
        {list(false)}
      </aside>
      <button
        className="threadTrigger"
        onClick={() => modal.current?.showModal()}
      >
        <History size={18} />
        المحادثات السابقة ({rows.length})<ChevronLeft size={18} />
      </button>
      <dialog
        className="threadDialog"
        ref={modal}
        aria-label="المحادثات السابقة"
      >
        {list(true)}
      </dialog>
    </>
  );
}
