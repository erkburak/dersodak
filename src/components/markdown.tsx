import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

/** [s. 4], [s. 4-5], [s. 1, s. 2], [s. 1; 3] gibi kaynak etiketleri. */
const CITATION = /\[(s\.\s*\d+(?:\s*[-–]\s*\d+)?(?:\s*[,;]\s*(?:s\.\s*)?\d+(?:\s*[-–]\s*\d+)?)*)\]/gi;
const PART = /(\d+)(?:\s*[-–]\s*(\d+))?/g;

function linkCitations(text: string, label: string) {
  return text.replace(CITATION, (_m, inner: string) =>
    [...inner.matchAll(PART)].map(([, a, b]) => `[${label} ${a}${b ? `-${b}` : ""}](#kaynak-${a})`).join(" "),
  );
}

/**
 * Markdown görüntüleyici. Metindeki [s. 4] etiketlerini kaynak sayfasına giden bağlantılara çevirir,
 * $...$ ve $$...$$ formüllerini KaTeX ile gösterir. Ham HTML işlenmez (XSS'e karşı güvenli).
 */
export function Markdown({ children, documentId, className = "", citeLabel = "s." }: { children: string; documentId?: string | null; className?: string; citeLabel?: string }) {
  const text = documentId ? linkCitations(children, citeLabel) : children;
  return (
    <div className={`prose-ders ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false, output: "htmlAndMathml" }]]}
        components={{
          a({ href, children: c }) {
            const m = href?.match(/^#kaynak-(\d+)$/);
            if (m && documentId) {
              return (
                <Link href={`/panel/dosyalar/${documentId}/sayfa/${m[1]}`} className="mx-0.5 inline-block rounded-md bg-brand-50 px-1.5 py-px align-baseline text-[0.8em] font-semibold text-brand-700 no-underline hover:bg-brand-100">
                  {c}
                </Link>
              );
            }
            const external = href?.startsWith("http");
            return <a href={href} className="font-medium text-brand-600 underline underline-offset-2" {...(external ? { target: "_blank", rel: "noreferrer nofollow" } : {})}>{c}</a>;
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
