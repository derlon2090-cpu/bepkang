"use client";
import { useEffect, useState } from "react";
import { z } from "zod";
import { grades } from "@/lib/kangaroo";
import { today, numericEqual, sessionQuestion } from "@/lib/daily";
import { Timer, BookOpen, CheckCircle2 } from "lucide-react";

const saved = z.object({
  day: z.number().int().positive(),
  round: z.number().int().nonnegative().max(100000),
  index: z.number().int().min(0).max(35),
  answers: z.record(
    z.string().regex(/^(?:[0-9]|[12]\d|3[0-5])$/),
    z.string().max(16),
  ),
  seen: z.array(z.number().int().min(0).max(35)).max(36),
  done: z.boolean(),
  end: z.number().int().nonnegative(),
  focus: z.number().int().min(0).max(5),
});
type Session = z.infer<typeof saved>;
function fresh(round = 0, focus = 0): Session {
  return {
    day: today(),
    round,
    index: focus,
    answers: {},
    seen: [],
    done: false,
    end: 0,
    focus,
  };
}
function restore(key: string, exam: boolean, count: number) {
  try {
    const result = saved.safeParse(
      JSON.parse(localStorage.getItem(key) ?? "null"),
    );
    if (result.success) {
      const s = result.data;
      if (s.index >= count) return fresh();
      if (exam)
        return s.end
          ? { ...s, seen: [], done: s.done || Date.now() >= s.end }
          : fresh();
      if (s.day === today()) return s;
      return fresh(0, s.focus);
    }
  } catch {}
  return fresh();
}
export default function Practice({ exam }: { exam: boolean }) {
  const [level, setLevel] = useState<number>();
  const lastLevel = exam ? "kangaroo:lastExam" : "kangaroo:lastPractice";
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let selected = 1;
      try {
        const raw = localStorage.getItem(lastLevel);
        if (raw && /^[0-4]$/.test(raw)) selected = Number(raw);
      } catch {}
      setLevel(selected);
    }, 0);
    return () => clearTimeout(timer);
  }, [lastLevel]);
  const [locked, setLocked] = useState(false);
  if (level === undefined)
    return (
      <main className="studio" role="status">
        تجهيز المستوى…
      </main>
    );
  return (
    <main className="studio">
      <span className="eyeline">
        {exam ? <Timer size={18} /> : <BookOpen size={18} />}كانجارو الرياضيات
      </span>
      <h1>{exam ? "اختبار تجريبي" : "تدريب المهارات"}</h1>
      <div className="tools">
        {grades.map((g, i) => (
          <button
            disabled={locked}
            key={g}
            aria-pressed={i === level}
            onClick={() => {
              try {
                localStorage.setItem(lastLevel, String(i));
              } catch {}
              setLevel(i);
            }}
          >
            الصفوف <bdi dir="ltr">{g}</bdi>
          </button>
        ))}
      </div>
      <SessionPanel
        key={level}
        level={level}
        exam={exam}
        setLocked={setLocked}
      />
    </main>
  );
}
function SessionPanel({
  exam,
  level,
  setLocked,
}: {
  exam: boolean;
  level: number;
  setLocked: (v: boolean) => void;
}) {
  const key = "kangaroo:v2:" + (exam ? "exam" : "practice") + level;
  const count = exam ? (level === 4 ? 30 : 24) : 36;
  const [state, setState] = useState<Session>();
  const [seconds, setSeconds] = useState(4500);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const s = restore(key, exam, count);
    const timer = window.setTimeout(() => {
      setState(s);
      setLocked(!!s.end && !s.done);
      if (s.end)
        setSeconds(Math.max(0, Math.ceil((s.end - Date.now()) / 1000)));
    }, 0);
    return () => clearTimeout(timer);
  }, [key, exam, count, setLocked]);
  useEffect(() => {
    if (!state) return;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      queueMicrotask(() => setOffline(true));
    }
    setLocked(!!state.end && !state.done);
  }, [state, key, setLocked]);
  const end = state?.end,
    done = state?.done;
  useEffect(() => {
    if (!end || done) return;
    function tick() {
      const left = Math.max(0, Math.ceil((end! - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setState((s) => (s ? { ...s, done: true } : s));
    }
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [end, done]);
  if (!state) return <p role="status">تجهيز الأسئلة…</p>;
  const { answers, seen, index, day, round } = state;
  const question = (i: number) => sessionQuestion(level, i, day, round, exam);
  const q = question(index),
    value = answers[index] ?? "",
    review = done || seen.includes(index);
  const list = Array.from({ length: count }, (_, i) => i);
  const correct = (i: number) =>
    numericEqual(answers[i] ?? "", question(i).answer);
  const answered = list.filter((i) => answers[i]?.trim()).length;
  const retry = list.find(
    (i) =>
      i !== index && i % 6 === index % 6 && !seen.includes(i) && !answers[i],
  );
  function patch(changes: Partial<Session>) {
    setState((prev) =>
      prev && prev.end && !prev.done && Date.now() >= prev.end
        ? { ...prev, done: true }
        : prev && { ...prev, ...changes },
    );
  }
  function finish() {
    if (!window.confirm("تسليم الإجابات وعرض الحلول؟")) return;
    const mistakes = [0, 1, 2, 3, 4, 5].map(
      (skill) =>
        list.filter((i) => i % 6 === skill && answers[i]?.trim() && !correct(i))
          .length,
    );
    patch({ done: true, focus: mistakes.indexOf(Math.max(...mistakes)) });
  }
  return (
    <>
      {offline && (
        <p role="alert">
          تعذر الحفظ في هذا المتصفح. أبقِ الصفحة مفتوحة لإكمال الجلسة.
        </p>
      )}
      {!exam && (
        <p className="muted">
          تتجدّد الأسئلة الستة الأولى يوميًا بتوقيت الرياض. تليها 30 مسألة
          للمراجعة. يُحفظ تقدّم اليوم على هذا الجهاز لكل مستوى.
        </p>
      )}
      {exam && !end ? (
        <div className="paper">
          <h2>{count} سؤالًا في 75 دقيقة</h2>
          <p>أدخل العدد فقط. يبقى المؤقّت فعالًا عند مغادرة الصفحة.</p>
          <button
            className="btn"
            onClick={() => {
              setSeconds(4500);
              patch({ end: Date.now() + 4500000 });
            }}
          >
            ابدأ الاختبار
          </button>
        </div>
      ) : (
        <section className="lesson">
          <article className="paper">
            {exam && !done && (
              <div className="eyeline">
                <Timer size={17} />
                المتبقي{" "}
                <bdi dir="ltr">
                  {Math.floor(seconds / 60)}:
                  {String(seconds % 60).padStart(2, "0")}
                </bdi>
              </div>
            )}
            <span className="eyeline">
              {!exam && index < 6 ? "تحدي اليوم · " : ""} السؤال {index + 1} من{" "}
              {count} · {q.category}
            </span>
            <h2>{q.prompt}</h2>
            <input
              className="entry"
              disabled={review}
              value={value}
              maxLength={16}
              placeholder="اكتب العدد فقط"
              aria-label="إجابتك"
              inputMode="numeric"
              onChange={(e) =>
                patch({ answers: { ...answers, [index]: e.target.value } })
              }
            />
            <div className="tools">
              <button
                disabled={!index}
                onClick={() => patch({ index: index - 1 })}
              >
                السابق
              </button>
              {!exam && !review && (
                <button
                  className="go"
                  disabled={!value.trim()}
                  onClick={() =>
                    patch({
                      seen: [...seen, index],
                      ...(!correct(index) && { focus: index % 6 }),
                    })
                  }
                >
                  تحقق
                </button>
              )}
              <button
                disabled={index === count - 1}
                onClick={() => patch({ index: index + 1 })}
              >
                التالي
              </button>
            </div>
            {review && (
              <div key={index} className="reveal" aria-live="polite">
                <b>
                  {correct(index) ? (
                    <>
                      <CheckCircle2 size={18} /> أحسنت، إجابتك صحيحة
                    </>
                  ) : (
                    "الإجابة الصحيحة " + q.answer
                  )}
                </b>
                <ol>
                  {q.steps.map((s, i) => (
                    <li
                      className="reveal"
                      style={{ animationDelay: i * 0.18 + "s" }}
                      key={s}
                    >
                      {s}
                    </li>
                  ))}
                </ol>
                <p dir="ltr">
                  {q.formula} = {q.answer}
                </p>
                <b>مراجعة النتيجة</b>
                <p dir="auto">{q.calculations[2]}</p>
                <small>{q.source}</small>
                {!exam && !done && !correct(index) && retry !== undefined && (
                  <div className="tools">
                    <button onClick={() => patch({ index: retry })}>
                      تدرّب على نفس المهارة
                    </button>
                  </div>
                )}
              </div>
            )}
          </article>
          <aside className="paper">
            <h3>
              {done
                ? "النتيجة " + list.filter(correct).length + " من " + count
                : "أجبت عن " + answered + " من " + count}
            </h3>
            <progress
              className="track"
              aria-label="الإنجاز"
              value={answered}
              max={count}
            />
            {done && !exam && (
              <p>
                تبدأ الجولة التالية بمهارة {question(state.focus).category}.
              </p>
            )}
            <div className="tools numbers">
              {list.map((i) => (
                <button
                  aria-current={index === i}
                  aria-pressed={!!answers[i]?.trim()}
                  data-result={
                    (done || seen.includes(i)) && !correct(i)
                      ? "wrong"
                      : undefined
                  }
                  key={i}
                  onClick={() => patch({ index: i })}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <button
              className="btn"
              onClick={() =>
                done
                  ? setState(fresh(round + 1, exam ? 0 : state.focus))
                  : finish()
              }
            >
              {done ? "جلسة جديدة" : "تسليم الإجابات"}
            </button>
          </aside>
        </section>
      )}
    </>
  );
}
