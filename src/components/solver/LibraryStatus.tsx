"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

export default function LibraryStatus({ initial }: { initial: number | null }) {
  const [count, setCount] = useState(initial);
  const [checking, setChecking] = useState(initial === null);
  useEffect(() => {
    if (!checking) return;
    const controller = new AbortController();
    fetch("/api/solve", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const { library } = await response.json();
        if (
          !controller.signal.aborted &&
          Number.isSafeInteger(library) &&
          library >= 0
        )
          setCount(library);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, [checking]);

  return (
    <p role="status">
      {checking ? (
        "جارٍ فحص مكتبة المراجع…"
      ) : count === null ? (
        <>
          تعذّر الاتصال بمكتبة المراجع الإضافية.
          <button
            type="button"
            className="eyeline"
            onClick={() => setChecking(true)}
          >
            <RefreshCw size={14} /> إعادة فحص الاتصال
          </button>
        </>
      ) : count === 1 ? (
        "مكتبة كانجارو متصلة · مرجع واحد"
      ) : (
        "مكتبة كانجارو متصلة · " + count + " من المراجع"
      )}
    </p>
  );
}
