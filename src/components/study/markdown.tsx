"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const styles = [
  "text-[15px] leading-7 [&>*:first-child]:mt-2 [&>*:last-child]:mb-0",
  "[&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:font-display [&_h1]:text-2xl [&_h1]:text-brand",
  "[&_h2]:mb-2 [&_h2]:mt-7 [&_h2]:border-l-[3px] [&_h2]:border-brand [&_h2]:pl-3 [&_h2]:font-display [&_h2]:text-lg",
  "[&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:font-medium [&_h3]:text-brand [&_h4]:mb-1 [&_h4]:mt-3 [&_h4]:font-medium",
  "[&_li]:marker:text-brand [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1",
  "[&_strong]:font-semibold [&_a]:underline [&_hr]:my-5",
  "[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-brand [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-muted [&_pre]:p-3",
  "[&_th]:border [&_th]:bg-brand/10 [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_td]:border [&_td]:px-3 [&_td]:py-1.5 [&_td]:align-top",
].join(" ");

/** Shows the model's Markdown. Raw HTML is never rendered, and images are dropped so a note can't make the browser call out. */
export function Markdown({ children }: { children: string }) {
  return (
    <div className={styles}>
      {/* eslint-disable-next-line @typescript-eslint/no-unused-vars */}
      <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={{ table: ({ node: _, ...p }) => <div className="my-3 overflow-x-auto"><table className="w-full border-collapse" {...p} /></div> }}>{children}</ReactMarkdown>
    </div>
  );
}
