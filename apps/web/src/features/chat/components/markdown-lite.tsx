import type { ReactNode } from "react";

/**
 * Minimal Markdown: paragraphs (blank-line separated) and inline `code` only.
 * No raw HTML, links, or lists.
 */
export function MarkdownLite({ text }: { text: string }) {
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  if (paragraphs.length === 0) return null;

  return (
    <div className="space-y-3 text-sm leading-relaxed">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="whitespace-pre-wrap">
          {renderInline(paragraph.trim())}
        </p>
      ))}
    </div>
  );
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /`([^`]+)`/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(<span key={key++}>{text.slice(last, match.index)}</span>);
    }
    nodes.push(
      <code key={key++} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
        {match[1]}
      </code>,
    );
    last = match.index + match[0].length;
  }

  if (last < text.length) {
    nodes.push(<span key={key++}>{text.slice(last)}</span>);
  }

  return nodes;
}
