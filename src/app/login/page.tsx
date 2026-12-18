"use client";

import { Brand, Geometry } from "@/components/Brand";
import { ArrowLeft, KeyRound, Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";

const messages: Record<string, string> = {
  "invalid-code": "الكود غير صحيح.",
  "expired-code": "انتهت صلاحية هذا الكود.",
  "inactive-code": "تم إيقاف هذا الكود.",
  "code-exhausted": "اكتمل عدد استخدامات هذا الكود.",
  unavailable: "خدمة الدخول غير متاحة مؤقتًا.",
};

export default function LoginPage() {
  const [show, setShow] = useState(false);
  const router = useRouter();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    if (!code.trim()) {
      setMessage("أدخل كود الدخول الخاص.");
      return;
    }
    setBusy(true);
    try {
      const result = await signIn("credentials", { code, redirect: false });
      setBusy(false);
      if (!result) throw Error();
      if (result.error) {
        setMessage(
          messages[result.code ?? ""] ?? "الكود غير صحيح أو منتهي الصلاحية.",
        );
        return;
      }
      const path =
        new URLSearchParams(window.location.search).get("callbackUrl") ?? "";
      router.replace(
        ["/train/kangaroo", "/mock-exam"].includes(path) ? path : "/solver",
      );
      router.refresh();
    } catch {
      setMessage(messages.unavailable);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="welcome">
      <div className="login-card">
        <section className="login-art">
          <Brand />
          <Geometry />
          <h2>كل مسألة تبدأ بفكرة.</h2>
          <p>اكتشف الفكرة، جرّب الحل، وراجع خطواتك.</p>
        </section>
        <section className="login-form">
          <span className="eyeline">
            <KeyRound size={17} />
            مساحة الطالب
          </span>
          <h1>أهلًا بك في كانجارو</h1>
          <p>أدخل كود المعلّم لبدء حلّ المسائل والتدرّب على الرياضيات.</p>
          <form onSubmit={submit}>
            <label htmlFor="code">كود الدخول</label>
            <div className="code-field">
              <input
                id="code"
                required
                type={show ? "text" : "password"}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="أدخل الكود"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="current-password"
                spellCheck={false}
                dir="ltr"
              />
              <button
                type="button"
                aria-label={show ? "إخفاء الكود" : "إظهار الكود"}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {message && (
              <p className="error" role="alert">
                {message}
              </p>
            )}
            <button className="btn" disabled={busy}>
              {busy ? "جارٍ التحقق…" : "دخول المنصة"}
              <ArrowLeft size={19} />
            </button>
          </form>
          <small>يُحفظ تقدّم التدريب في هذا المتصفح على جهازك.</small>
        </section>
      </div>
    </main>
  );
}
