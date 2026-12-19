import "katex/dist/katex.min.css";
import type { Metadata } from "next";
import "@fontsource-variable/noto-sans-arabic";
import "./kangaroo.css";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "كانجارو الرياضيات | المدرّب الذكي",
  description: "منصة تدريب عربية للحل البصري",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <Navbar />
        {children}
      </body>
    </html>
  );
}
