import katex from "katex";
import { Fragment } from "react";
export function MathText({ value = "" }: { value?: string }) {
  return (
    <>
      {value.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g).map((chunk, i) => {
        if (i % 2 === 0 || chunk.length > 1500)
          return <Fragment key={i}>{chunk}</Fragment>;
        const display = chunk.startsWith("$$");
        const n = display ? 2 : 1;
        try {
          const html = katex.renderToString(chunk.slice(n, -n), {
            displayMode: display,
            trust: false,
            throwOnError: true,
            strict: "error",
            maxExpand: 200,
            maxSize: 8,
          });
          return (
            <span
              key={i}
              className={display ? "formula block" : "formula"}
              dir="ltr"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        } catch {
          return <bdi key={i}>{chunk}</bdi>;
        }
      })}
    </>
  );
}
