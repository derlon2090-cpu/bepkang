"use client";
import { useState, useRef } from "react";
import {
  ArrowLeft,
  Pin,
  PinOff,
  Trash2,
  History,
  Image as ImageIcon,
  MessageSquareText,
  Search,
  Clock3,
} from "lucide-react";
import { changeConversation, type Entry } from "@/lib/solver-history";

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
  busy,
  reopen,
  onChange,
}: {
  rows: Entry[];
  busy: boolean;
  reopen: (id: number) => void;
  onChange: (rows: Entry[]) => void;
}) {
  const [term, setTerm] = useState("");
  const [limit, setLimit] = useState(6);
  const [pending, setPending] = useState<Entry>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const items = rows
    .filter((row) =>
      clean(
        [row.question, row.category, row.preview, row.id].join(" "),
      ).includes(clean(term.trim())),
    )
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  async function update(item: Entry, action: "pin" | "unpin" | "delete") {
    if (saving || busy) return;
    setSaving(true);
    setError("");
    try {
      await changeConversation(item.id, action);
      onChange(
        action === "delete"
          ? rows.filter((row) => row.id !== item.id)
          : rows.map((row) =>
              row.id === item.id ? { ...row, pinned: action === "pin" } : row,
            ),
      );
      if (action === "delete") {
        dialog.current?.close();
        if (rows.length === 1) setTerm("");
      }
    } catch {
      setError("تعذّر تحديث المحادثة على هذا الجهاز. حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="threadPanel" aria-labelledby="history-title">
      <header>
        <h2 id="history-title">
          <History size={23} />
          المحادثات السابقة <span>{rows.length}</span>
        </h2>
        {!!rows.length && (
          <label className="threadSearch">
            <Search size={17} />
            <input
              type="search"
              aria-label="البحث في المحادثات"
              placeholder="ابحث في المحادثات…"
              value={term}
              onChange={(e) => {
                setTerm(e.target.value);
                setLimit(6);
              }}
            />
          </label>
        )}
      </header>
      {error && !pending && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!items.length && (
        <div className="threadEmpty" role="status">
          <MessageSquareText size={24} />
          {rows.length
            ? "لم نجد محادثة بهذا البحث."
            : "ستظهر محادثاتك هنا بعد حل أول مسألة."}
        </div>
      )}
      <div className="threadGrid">
        {items.slice(0, limit).map((item) => {
          const label = group(item.updated);
          const pin = item.pinned ? "إلغاء التثبيت" : "تثبيت المحادثة";
          return (
            <article
              key={item.id}
              className="threadCard"
              data-pinned={!!item.pinned}
            >
              <div className="threadHead">
                <span className="threadTopic">
                  {item.image ? (
                    <ImageIcon size={17} />
                  ) : (
                    <MessageSquareText size={17} />
                  )}
                  {item.category || "مسألة"}
                </span>
                <button
                  disabled={busy || saving}
                  className="pinThread"
                  title={pin}
                  aria-label={pin}
                  aria-pressed={!!item.pinned}
                  onClick={() => update(item, item.pinned ? "unpin" : "pin")}
                >
                  {item.pinned ? <PinOff size={17} /> : <Pin size={17} />}
                </button>
                <button
                  disabled={busy || saving}
                  className="deleteThread"
                  title="حذف المحادثة"
                  aria-label="حذف المحادثة"
                  onClick={() => {
                    setPending(item);
                    setError("");
                    dialog.current?.showModal();
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <button
                disabled={busy || saving}
                className="threadRow"
                onClick={() => reopen(item.id)}
              >
                <span className="threadTitle" dir="auto">
                  {item.question}
                </span>
                {item.preview && (
                  <span className="threadPreview" dir="auto">
                    {item.preview}
                  </span>
                )}
                <span className="threadFoot">
                  {item.pinned && (
                    <b>
                      <Pin size={13} />
                      مثبّتة
                    </b>
                  )}
                  <Clock3 size={14} />
                  {item.updated
                    ? label === "اليوم" || label === "أمس"
                      ? label + "، " + clock.format(item.updated)
                      : date.format(item.updated)
                    : "السؤال رقم " + item.id}
                  <ArrowLeft size={17} />
                </span>
              </button>
            </article>
          );
        })}
      </div>
      {items.length > limit && (
        <button className="moreThreads" onClick={() => setLimit((n) => n + 6)}>
          عرض المزيد ({items.length - limit})
        </button>
      )}
      <dialog
        className="deleteDialog"
        ref={dialog}
        aria-labelledby="delete-title"
        onCancel={(e) => {
          if (saving) e.preventDefault();
        }}
        onClose={() => {
          setPending(undefined);
          setError("");
        }}
      >
        <h3 id="delete-title">حذف المحادثة؟</h3>
        <p dir="auto">{pending?.question}</p>
        <p>
          سيُحذف الحل وكل رسائل المتابعة وأي صورة محفوظة من هذا المتصفح. لا يمكن
          التراجع عن الحذف.
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div>
          <button disabled={saving} onClick={() => dialog.current?.close()}>
            إلغاء
          </button>
          <button
            disabled={saving || busy}
            onClick={() => pending && update(pending, "delete")}
          >
            تأكيد الحذف
          </button>
        </div>
      </dialog>
    </section>
  );
}
