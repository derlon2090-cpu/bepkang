"use client";
import { Brand } from "./Brand";
import { LogOut, Plus, BookOpen, Timer, ScanLine } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/login") return null;
  const fresh = () => {
    if (pathname === "/solver") window.dispatchEvent(new Event("new-puzzle"));
    else router.push("/solver");
  };
  return (
    <header className="site-navbar">
      <div className="navbar-inner">
        <Link href="/solver">
          <Brand />
        </Link>
        <nav aria-label="أقسام المنصة">
          {(
            [
              ["/solver", "الحل", ScanLine],
              ["/train/kangaroo", "التدريب", BookOpen],
              ["/mock-exam", "الاختبار", Timer],
            ] as const
          ).map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <button className="new-chat-btn" onClick={fresh}>
          <Plus size={17} />
          مسألة جديدة
        </button>
        <button
          className="logout-btn"
          aria-label="تسجيل الخروج"
          title="تسجيل الخروج"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          <LogOut size={19} />
        </button>
      </div>
    </header>
  );
}
