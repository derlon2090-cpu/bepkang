"use client";
import Conversations from "@/components/solver/Conversations";
import LibraryStatus from "@/components/solver/LibraryStatus";
import { MathText } from "@/components/MathText";
import {
  type Result,
  type Entry,
  type Message,
  saveMessages,
  readSolution,
  savedList,
  saveSolution,
} from "@/lib/solver-history";
import { ArrowRight, LoaderCircle, Square, Star } from "lucide-react";
/* Native blob previews retain the source aspect ratio for SVG overlays. */
/* eslint-disable @next/next/no-img-element */
import { useState, useEffect, useRef } from "react";
import type { Page } from "@/lib/sources";
import { readPages } from "@/lib/read-pages";
import { compressImage, captureScreen } from "@/lib/image-compress";
import { Geometry } from "@/components/Brand";
import {
  Paperclip,
  ImagePlus,
  Scan,
  ShieldCheck,
  ArrowLeft,
  BookOpen,
  Shapes,
  Grid2X2,
  Lightbulb,
  Files,
} from "lucide-react";
import { bank } from "@/lib/kangaroo";

export default function Solver() {
  const [text, setText] = useState(""),
    [attachment, setAttachment] = useState<{ file: File; url: string }>(),
    [pages, setPages] = useState<Page[]>([]);
  const [deep, setDeep] = useState(false),
    [result, setResult] = useState<Result>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(""),
    [messages, setMessages] = useState<Message[]>([]);
  const [index, setIndex] = useState(0),
    [play, setPlay] = useState(false);
  const [history, setHistory] = useState<Entry[]>([]);
  const [questionId, setQuestionId] = useState<number>();
  const [storageWarning, setStorageWarning] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [approval, setApproval] = useState("");
  const [notice, setNotice] = useState("");
  const promotion = useRef<AbortController | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const solution = result?.solution,
    step = solution?.steps[index],
    length = solution?.steps.length ?? 0;
  const file = attachment?.file,
    url = attachment?.url;
  useEffect(() => {
    let mounted = true;
    savedList()
      .then((rows) => {
        if (mounted) setHistory(rows);
      })
      .catch(() => {
        if (mounted) setStorageWarning("تعذّر فتح سجل الحلول في هذا المتصفح.");
      });
    return () => {
      mounted = false;
    };
  }, []);
  async function reopen(id: number) {
    if (active.current || busy) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy("فتح الحل…");
    try {
      const saved = await readSolution(id);
      if (!saved) throw Error();
      if (controller.signal.aborted) return;
      setFile(saved.file);
      setResult(saved.result);
      setQuestionId(id);
      setIndex(0);
      setPlay(false);
      setError("");
      setNotice("");
      setText("");
      setMessages(saved.messages ?? []);
      setApproval("");
      window.scrollTo(0, 0);
    } catch {
      if (!controller.signal.aborted)
        setError("تعذّر فتح الحل المحفوظ على هذا الجهاز.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy("");
      }
    }
  }
  async function promote() {
    if (!solution || promotion.current) return;
    const controller = new AbortController();
    promotion.current = controller;
    setApproval("جارٍ الحفظ…");
    try {
      const response = await fetch("/api/references/promote", {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ solution }),
      });
      const data = await response.json();
      if (!controller.signal.aborted)
        setApproval(
          response.ok ? "تم اعتماد المرجع" : data.error || "تعذر الحفظ",
        );
    } catch {
      if (!controller.signal.aborted) setApproval("تعذر الحفظ");
    } finally {
      if (promotion.current === controller) promotion.current = null;
    }
  }
  function cancel() {
    active.current?.abort();
    active.current = null;
    setBusy("");
    setNotice("أوقفت التحليل. يمكنك تعديل السؤال وإعادة إرساله.");
  }
  function setFile(next?: File) {
    setAttachment(
      next ? { file: next, url: URL.createObjectURL(next) } : undefined,
    );
  }
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const sending =
    busy === "تحضير الشرح…" || busy === "مقارنة المصادر وحل المسألة…";
  useEffect(() => {
    function reset() {
      window.scrollTo(0, 0);
      active.current?.abort();
      active.current = null;
      promotion.current?.abort();
      promotion.current = null;
      setApproval("");
      setNotice("");
      setBusy("");
      setResult(undefined);
      setQuestionId(undefined);
      requestAnimationFrame(() =>
        inputRef.current?.focus({ preventScroll: true }),
      );
      setText("");
      setError("");
      setMessages([]);
      setFile(undefined);
      setPlay(false);
      setIndex(0);
    }
    window.addEventListener("new-puzzle", reset);
    return () => {
      window.removeEventListener("new-puzzle", reset);
      promotion.current?.abort();
      active.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!play || index >= length - 1) return;
    const timer = setTimeout(() => setIndex(index + 1), 4300);
    return () => clearTimeout(timer);
  }, [index, play, length]);
  async function attach(files: File[]) {
    if (!files.length || busy) return;
    setError("");
    setBusy("تجهيز المرفقات…");
    try {
      if (files.filter((f) => f.type.startsWith("image/")).length > 1)
        throw Error("أرفق صورة سؤال واحدة في كل مرة.");
      const extra: Page[] = [];
      for (const f of files) {
        if (f.type.startsWith("image/")) setFile(await compressImage(f));
        else extra.push(...(await readPages(f)));
      }
      if (extra.length) {
        const all = [...pages, ...extra];
        if (all.length > 500 || new Blob([JSON.stringify(all)]).size > 3000000)
          throw Error(
            "قسّم المراجع إلى مجموعات أصغر من 3 ميغابايت نصية و500 صفحة.",
          );
        setPages(all);
      }
    } catch (e) {
      setError(
        e instanceof Error && /^[ء-ي]/.test(e.message)
          ? e.message
          : "تعذرت قراءة المرفق. جرّب صورة أو ملف PDF نصيًا أصغر أو TXT.",
      );
    } finally {
      setBusy("");
    }
  }
  async function send(input = text) {
    if (active.current || busy || (!input.trim() && (!file || solution)))
      return;
    const controller = new AbortController();
    active.current = controller;
    setNotice("");
    const timer = setTimeout(
      () => controller.abort(),
      solution ? 35000 : 145000,
    );
    setError("");
    setBusy(solution ? "تحضير الشرح…" : "مقارنة المصادر وحل المسألة…");
    try {
      const form = new FormData();
      form.set("text", input);

      form.set("deepMode", String(deep));
      form.set("pages", JSON.stringify(pages));
      if (file) form.set("image", file);
      const response = await fetch(
        solution ? "/api/solve/chat" : "/api/solve",
        {
          method: "POST",
          signal: controller.signal,
          ...(solution
            ? {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  solution,
                  references: result?.report.matches,
                  question: input,
                  history: messages
                    .slice(-10)
                    .map((m) => ({ ...m, content: m.content.slice(0, 3000) })),
                }),
              }
            : { body: form }),
        },
      );
      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) throw Error("توقف التحليل");
      if (!response.ok || !data)
        throw Error(data?.error || "لم يكتمل الطلب. حاول مجددًا.");
      if (solution) {
        if (typeof data.answer !== "string") throw Error("تعذرت قراءة الشرح.");
        const next: Message[] = [
          ...messages,
          { role: "user", content: input },
          { role: "assistant", content: data.answer },
        ];
        setMessages(next);
        if (questionId !== undefined) {
          try {
            const entry = await saveMessages(
              questionId,
              next,
              controller.signal,
            );
            if (!controller.signal.aborted)
              setHistory((rows) => [
                entry,
                ...rows.filter((row) => row.id !== questionId),
              ]);
          } catch {
            if (!controller.signal.aborted)
              setStorageWarning("لم تُحفظ آخر رسائل المتابعة على هذا الجهاز.");
          }
        }
      } else {
        if (
          !Array.isArray(data.solution?.steps) ||
          !data.solution.steps.length ||
          !data.report?.verifiedBy ||
          typeof data.solution.finalAnswer !== "string" ||
          !data.solution.finalAnswer.trim() ||
          !data.solution.constraintsVerification?.length
        )
          throw Error("الرد غير مكتمل.");
        setIndex(0);
        try {
          const entry = await saveSolution(
            file ? data.solution.problemSummary : input.trim(),
            data,
            file,
            controller.signal,
          );
          if (controller.signal.aborted) throw Error();
          setHistory((rows) => [
            entry,
            ...rows.filter((r) => r.id !== entry.id),
          ]);
          setQuestionId(entry.id);
          setStorageWarning("");
        } catch {
          if (controller.signal.aborted) throw Error("توقف الحفظ");
          setStorageWarning(
            "ظهر الحل، لكن تعذّر حفظه على هذا الجهاز. تحقّق من مساحة المتصفح.",
          );
        }
        setResult(data);
        setPlay(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      }
      setText((current) => (current === input ? "" : current));
      requestAnimationFrame(() => {
        if (!solution) window.scrollTo(0, 0);
        else
          document.querySelector(".compose")?.scrollIntoView({ block: "end" });
      });
    } catch (e) {
      if (active.current === controller)
        setError(
          controller.signal.aborted
            ? "انتهت مهلة التحليل. أعد المحاولة."
            : e instanceof Error
              ? e.message
              : "تعذر الاتصال.",
        );
    } finally {
      clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        setBusy("");
      }
    }
  }
  return (
    <div className={history.length ? "conversationLayout" : undefined}>
      {!!history.length && (
        <Conversations
          rows={history}
          current={questionId}
          busy={!!busy}
          reopen={reopen}
        />
      )}
      <main className={solution ? "studio solved" : "studio solver-start"}>
        {solution && (
          <div className="solution-bar">
            <button
              onClick={() => window.dispatchEvent(new Event("new-puzzle"))}
            >
              <ArrowRight size={18} />
              رجوع لحل سؤال آخر
            </button>
            {questionId !== undefined && <b>السؤال رقم {questionId}</b>}
          </div>
        )}
        {storageWarning && <p role="status">{storageWarning}</p>}
        {!solution ? (
          <section className="intro">
            <div>
              <span className="eyeline">
                <BookOpen size={17} />
                كانجارو الرياضيات
              </span>
              <h1>
                نفهم المسألة، <em>خطوة بخطوة.</em>
              </h1>
              <p>
                أرسل السؤال كاملًا مع الخيارات. نوضح مع الإجابة كيف تحقّقنا منها.
              </p>
            </div>
            <Geometry />
          </section>
        ) : (
          <section className="lesson">
            <div className="paper">
              <span className="eyeline">{solution.category}</span>
              <h2>
                <MathText value={solution.problemSummary} />
              </h2>
              {url && (
                <div className="figure">
                  <img src={url} alt="المسألة" />
                  {step && (
                    <svg
                      viewBox="0 0 1000 1000"
                      preserveAspectRatio="none"
                      key={index}
                    >
                      {step.box && (
                        <rect
                          x={step.box.xmin}
                          y={step.box.ymin}
                          width={Math.max(0, step.box.xmax - step.box.xmin)}
                          height={Math.max(0, step.box.ymax - step.box.ymin)}
                        />
                      )}{" "}
                      {step.toPoint && (
                        <circle
                          cx={step.toPoint.x}
                          cy={step.toPoint.y}
                          r="36"
                        />
                      )}
                      {step.fromPoint && step.toPoint && (
                        <line
                          x1={step.fromPoint.x}
                          y1={step.fromPoint.y}
                          x2={step.toPoint.x}
                          y2={step.toPoint.y}
                        />
                      )}
                    </svg>
                  )}
                </div>
              )}
              {result?.report.diagram && (
                <details>
                  <summary>تحليل الشكل والمعطيات</summary>
                  <MathText value={result.report.diagram} />
                </details>
              )}
              <div className="segments">
                {solution.steps.map((s, i) => (
                  <button
                    key={i}
                    aria-label={"الخطوة " + (i + 1)}
                    aria-pressed={i <= index}
                    onClick={() => {
                      setIndex(i);
                      setPlay(false);
                    }}
                  />
                ))}
              </div>
              <div className="reveal" key={index} aria-live="polite">
                <b>
                  الخطوة {index + 1} من {length} · {step?.actionBadge}
                </b>
                <h3>
                  <MathText value={step?.instruction} />
                </h3>
                <p dir="auto">
                  <MathText value={step?.stateAfterMove} />
                </p>
              </div>
              <div className="tools">
                <button
                  disabled={!index}
                  onClick={() => {
                    setPlay(false);
                    setIndex(index - 1);
                  }}
                >
                  السابق
                </button>
                <button
                  onClick={() => {
                    if (index === length - 1) {
                      setIndex(0);
                      setPlay(true);
                    } else setPlay(!play);
                  }}
                >
                  {index === length - 1
                    ? "↻ إعادة"
                    : play
                      ? "Ⅱ إيقاف"
                      : "▶ تشغيل"}
                </button>
                <button
                  disabled={index === length - 1}
                  onClick={() => {
                    setPlay(false);
                    setIndex(index + 1);
                  }}
                >
                  التالي
                </button>
              </div>
              <details
                onToggle={(e) => {
                  if (e.currentTarget.open) setPlay(false);
                }}
              >
                <summary>عرض جميع خطوات الحل</summary>
                <ol>
                  {solution.steps.map((item, i) => (
                    <li key={i}>
                      <MathText value={item.instruction} />
                      <div dir="auto">
                        <MathText value={item.stateAfterMove} />
                      </div>
                    </li>
                  ))}
                </ol>
              </details>
            </div>
            <aside>
              <div className="paper answerBox">
                <small>الإجابة النهائية</small>
                <span className="verificationBadge">
                  {
                    {
                      verified: "مُتحقَّق برمجيًا",
                      consensus: "تحقق بالاتفاق",
                      reference: "مطابق لمفتاح الإجابة",
                      review: "تقديري · يحتاج مراجعة",
                    }[result?.report.method ?? "review"]
                  }
                </span>
                <h2 dir="auto">
                  <MathText value={solution.finalAnswer} />
                </h2>
                <p dir="auto">
                  <MathText value={solution.verificationExplanation} />
                </p>
                <details>
                  <summary>أعد المحاولة بخطوات أبسط</summary>
                  <ol>
                    {solution.steps.map((item, i) => (
                      <li key={i}>
                        <MathText
                          value={
                            item.actionBadge +
                            " · " +
                            (item.instruction.split(/[.؟!]\s+/u)[0] ||
                              item.stateAfterMove)
                          }
                        />
                      </li>
                    ))}
                  </ol>
                  <strong>
                    النتيجة <MathText value={solution.finalAnswer} />
                  </strong>
                </details>
                <details>
                  <summary>كيف تحققنا؟</summary>
                  {solution.constraintsVerification.map((c, i) => (
                    <p key={i}>
                      <b>
                        <MathText value={c.rule} />
                      </b>{" "}
                      · <MathText value={c.proof} />
                    </p>
                  ))}
                </details>
              </div>
              {result?.canPromote && (
                <div className="tools">
                  <button
                    onClick={promote}
                    disabled={
                      approval === "تم اعتماد المرجع" ||
                      approval === "جارٍ الحفظ…"
                    }
                  >
                    <Star size={17} />
                    اعتماد كمرجع تدريبي
                  </button>
                  <span role="status">{approval}</span>
                </div>
              )}
              {result && (
                <div className="paper refs">
                  <b>
                    <Files size={18} /> مصدر التحقق
                  </b>
                  <p>{result.report.verifiedBy}</p>
                  <p>
                    {file ? "الصورة المرفقة" : "النص المدخل"} ·{" "}
                    {result.report.read} صفحة مقروءة · {result.report.bank}{" "}
                    تمرينًا
                  </p>
                  <LibraryStatus
                    key={questionId}
                    initial={result.report.library}
                  />
                  {result.report.archive && (
                    <p>
                      أرشيف كانجارو 2020–2024 · {result.report.archive.files}{" "}
                      ملفًا · {result.report.archive.questions} سؤالًا مفهرسًا
                    </p>
                  )}
                  {!!result.report.skipped && (
                    <p>تعذرت قراءة {result.report.skipped} صفحة دون نص.</p>
                  )}

                  {result.report.matches.map((m, i) => (
                    <details key={i}>
                      <summary>
                        {m.exact ? "تطابق نصي" : "تشابه فقط"} · {m.name}
                        {m.page ? " · ص " + m.page : ""}
                      </summary>
                      <p>{m.excerpt}</p>
                    </details>
                  ))}
                </div>
              )}
            </aside>
          </section>
        )}
        {messages.map((m, i) => (
          <div className={"paper chatBubble " + m.role} key={i}>
            <strong>{m.role === "user" ? "أنت" : "مساعد كانجارو"}</strong>
            <MathText value={m.content} />
          </div>
        ))}
        <div
          className="paper compose"
          aria-busy={!!busy}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!solution) void attach(Array.from(e.dataTransfer.files));
          }}
        >
          {!solution && url && (
            <button disabled={!!busy} onClick={() => setFile(undefined)}>
              <img width="72" src={url} alt="المرفق" /> ×
            </button>
          )}
          <textarea
            ref={inputRef}
            aria-label="السؤال"
            placeholder={
              solution
                ? "اسألني عن خطوة أو طريقة أخرى…"
                : "اكتب مسألة كانجارو هنا أو الصق صورة…"
            }
            value={text}
            maxLength={solution ? 1000 : 6000}
            onPaste={(e) => {
              if (!solution && e.clipboardData.files.length) {
                e.preventDefault();
                void attach(Array.from(e.clipboardData.files));
              }
            }}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && sending) {
                cancel();
                return;
              }
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <div className="tools">
            {!solution && (
              <>
                <label>
                  <ImagePlus size={18} />
                  صورة
                  <input
                    className="visually-hidden"
                    type="file"
                    disabled={!!busy}
                    accept="image/*"
                    onChange={(e) => {
                      void attach(Array.from(e.target.files ?? []));
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  disabled={!!busy}
                  onClick={async () => {
                    if (!navigator.mediaDevices?.getDisplayMedia) {
                      camera.current?.click();
                      return;
                    }
                    setBusy("التقاط الشاشة…");
                    try {
                      setFile(await captureScreen());
                      setError("");
                    } catch {
                      setError(
                        "لم يتم التقاط الشاشة. اسمح بالمشاركة أو ارفع صورة.",
                      );
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  <Scan size={18} />
                  تصوير الشاشة
                </button>
                <input
                  ref={camera}
                  hidden
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    void attach(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
                <label>
                  <Paperclip size={18} />
                  مراجع PDF / TXT
                  <input
                    className="visually-hidden"
                    multiple
                    disabled={!!busy}
                    type="file"
                    accept=".pdf,.txt"
                    onChange={(e) => {
                      void attach(Array.from(e.target.files ?? []));
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  disabled={!!busy}
                  aria-pressed={deep}
                  onClick={() => setDeep(!deep)}
                >
                  <ShieldCheck size={18} />
                  تفكير أعمق
                </button>
              </>
            )}
            {busy ? (
              <div className="processing">
                <span role="status">
                  <LoaderCircle className="spinner" size={23} />
                  {busy}
                </span>
                {sending && (
                  <button className="stop" onClick={cancel}>
                    <Square size={13} fill="currentColor" />
                    إيقاف
                  </button>
                )}
              </div>
            ) : (
              <button
                className="go"
                disabled={!text.trim() && (!file || !!solution)}
                onClick={() => send()}
              >
                {solution ? "إرسال" : "حلّ المسألة"} <ArrowLeft size={18} />
              </button>
            )}
          </div>
          {!!pages.length && (
            <p>
              {[...new Set(pages.map((p) => p.name))].join("، ")} ·{" "}
              {pages.length} صفحة · {pages.filter((p) => !p.text).length} بلا نص{" "}
              <button disabled={!!busy} onClick={() => setPages([])}>
                إزالة المراجع
              </button>
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </div>
        {!solution && (
          <>
            <p className="caption">
              يبقى المرجع متاحًا حتى إزالته أو تحديث الصفحة. تُحفظ المحادثة وصورة
              السؤال في هذا المتصفح على جهازك.
            </p>
            <h3 className="example-title">جرّب مثالًا مشروحًا</h3>
            <div className="samples">
              {[0, 3, 4].map((n, i) => (
                <button
                  disabled={!!busy || !!file}
                  key={n}
                  onClick={() => send(bank[n].prompt)}
                >
                  <b>
                    {i === 0 ? (
                      <Shapes />
                    ) : i === 1 ? (
                      <Lightbulb />
                    ) : (
                      <Grid2X2 />
                    )}
                    {bank[n].category}
                    <ArrowLeft size={18} />
                  </b>
                  <span>{bank[n].prompt}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
