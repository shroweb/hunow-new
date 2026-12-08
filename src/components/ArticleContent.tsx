import { type ReactNode } from "react";
import { autoLink, autoLinkMarkdown, type Entity } from "@/lib/autolink";
import { sanitizeHtml } from "@/lib/sanitize";

interface Block {
  type: "p" | "h2" | "h3" | "blockquote" | "image" | "divider";
  text?: string;
  src?: string;
  alt?: string;
  id?: string;
}

function slugId(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function applyInline(text: string) {
  // Bold, italic, links
  const parts: (string | ReactNode)[] = [];
  const re = /(\*\*(.+?)\*\*|\*(.+?)\*|\[(.+?)\]\((.+?)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[2]) parts.push(<strong key={key++}>{m[2]}</strong>);
    else if (m[3]) parts.push(<em key={key++}>{m[3]}</em>);
    else if (m[4] && m[5])
      parts.push(
        <a
          key={key++}
          href={m[5]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-accent"
        >
          {m[4]}
        </a>,
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function parseContent(raw: string): Block[] {
  const lines = raw.split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      const text = line.slice(3);
      blocks.push({ type: "h2", text, id: slugId(text) });
    } else if (line.startsWith("### ")) {
      const text = line.slice(4);
      blocks.push({ type: "h3", text, id: slugId(text) });
    } else if (line.startsWith("> ")) {
      blocks.push({ type: "blockquote", text: line.slice(2) });
    } else if (line.startsWith("---")) {
      blocks.push({ type: "divider" });
    } else if (line.match(/^!\[(.*)]\((.+)\)$/)) {
      const m = line.match(/^!\[(.*?)]\((.+?)\)$/)!;
      blocks.push({ type: "image", alt: m[1], src: m[2] });
    } else {
      // Accumulate paragraph lines
      const para: string[] = [line];
      while (
        i + 1 < lines.length &&
        lines[i + 1].trim() &&
        !lines[i + 1].startsWith("#") &&
        !lines[i + 1].startsWith(">") &&
        !lines[i + 1].startsWith("---") &&
        !lines[i + 1].match(/^!\[/)
      ) {
        i++;
        para.push(lines[i].trim());
      }
      blocks.push({ type: "p", text: para.join(" ") });
    }
    i++;
  }
  return blocks;
}

function normaliseForCompare(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#039;|&apos;|['’]/g, "")
    .replace(/&quot;|["“”]/g, "")
    .replace(/&amp;/g, "&")
    .replace(/[^a-z0-9]+/gi, " ")
    .toLowerCase()
    .trim();
}

function cleanAndPrepareHtml(raw: string, excerpt?: string): string {
  // 1. Remove empty headings, empty paragraphs, and empty <img> tags left by rich-text editors
  let html = raw
    .replace(/<(h[2-4]|p)[^>]*>(?:\s|<br\s*\/?>|&nbsp;)*<\/\1>/gi, "")
    .replace(/<img\b[^>]*\bsrc\s*=\s*(?:""|'')[^>]*\/?>/gi, "")
    .replace(/<img\b(?![^>]*\bsrc\s*=)[^>]*\/?>/gi, "");

  // 2. Strip duplicate opening paragraph if it repeats the standfirst/excerpt verbatim
  if (excerpt) {
    const normExcerpt = normaliseForCompare(excerpt);
    if (normExcerpt.length > 25) {
      const firstPMatch = html.match(/^\s*(<p[^>]*>[\s\S]*?<\/p>)/i);
      if (firstPMatch) {
        const normFirstP = normaliseForCompare(firstPMatch[1]);
        if (
          normFirstP === normExcerpt ||
          (normFirstP.length > 25 &&
            (normFirstP.startsWith(normExcerpt.slice(0, 60)) ||
              normExcerpt.startsWith(normFirstP.slice(0, 60))))
        ) {
          html = html.slice(firstPMatch[0].length);
        }
      }
    }
  }

  // 3. Inject anchor IDs onto h2/h3 headings that don't have one so TableOfContents jump-links work
  html = html.replace(/<(h[23])([^>]*)>([\s\S]*?)<\/\1>/gi, (full, tag, attrs, inner) => {
    const plain = inner.replace(/<[^>]+>/g, "").trim();
    if (!plain) return "";
    if (/\bid\s*=/i.test(attrs)) return full;
    const id = slugId(plain);
    return `<${tag}${attrs} id="${id}">${inner}</${tag}>`;
  });

  return html;
}

function extractHtmlHeadings(raw: string): Array<{ type: "h2" | "h3"; text: string; id: string }> {
  const headings: Array<{ type: "h2" | "h3"; text: string; id: string }> = [];
  const re = /<(h[23])([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const plain = m[3].replace(/<[^>]+>/g, "").trim();
    const explicitId = m[2].match(/\s+id\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const text = plain
      .replace(/&amp;/g, "&")
      .replace(/&#039;|&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .trim();
    if (!text) continue;
    headings.push({
      type: m[1].toLowerCase() as "h2" | "h3",
      text,
      id: explicitId?.[1] ?? explicitId?.[2] ?? explicitId?.[3] ?? slugId(plain),
    });
  }
  return headings;
}

export function TableOfContents({ content }: { content: string }) {
  const isHtml = content.trimStart().startsWith("<");
  const headings = isHtml
    ? extractHtmlHeadings(content)
    : parseContent(content)
        .filter((b): b is Block & { type: "h2" | "h3"; text: string; id: string } =>
          (b.type === "h2" || b.type === "h3") && Boolean(b.text && b.id),
        );
  const mainHeadings = headings.filter((heading) => heading.type === "h2");
  const links = mainHeadings.length >= 3 ? mainHeadings : headings;
  if (links.length < 3) return null;

  return (
    <nav aria-label="On this page" className="no-print mb-10 border-y border-border">
      <details open={links.length <= 6} className="group">
        <summary className="cursor-pointer py-3 text-sm font-semibold marker:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-4">
          On this page <span className="ml-2 font-normal text-muted-foreground">({links.length})</span>
        </summary>
        <ul className="grid gap-x-7 pb-3 sm:grid-cols-2">
          {links.map((heading, index) => (
            <li key={index} className="border-t border-border">
              <a
                href={`#${heading.id}`}
                className="block py-2.5 text-sm leading-snug text-foreground/85 underline-offset-4 hover:underline focus-visible:outline-2"
              >
                {heading.text}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </nav>
  );
}

/** Renders HTML content from the Tiptap editor */
export function ArticleHtml({
  content,
  entities,
  excerpt,
}: {
  content: string;
  entities?: Entity[];
  excerpt?: string;
}) {
  const prepared = cleanAndPrepareHtml(content, excerpt);
  const html = entities?.length ? autoLink(prepared, entities) : prepared;
  return <div className="prose-hunow" dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}

/** Auto-detects HTML vs legacy markdown */
export function ArticleContent({
  content,
  entities,
  excerpt,
}: {
  content: string;
  entities?: Entity[];
  excerpt?: string;
}) {
  if (content.trimStart().startsWith("<"))
    return <ArticleHtml content={content} entities={entities} excerpt={excerpt} />;
  return <ArticleContentLegacy content={content} entities={entities} excerpt={excerpt} />;
}

function ArticleContentLegacy({
  content,
  entities,
  excerpt,
}: {
  content: string;
  entities?: Entity[];
  excerpt?: string;
}) {
  const rawBlocks = parseContent(content);
  const normExcerpt = excerpt ? normaliseForCompare(excerpt) : "";
  const blocks =
    normExcerpt.length > 25 &&
    rawBlocks[0]?.type === "p" &&
    normaliseForCompare(rawBlocks[0].text ?? "") === normExcerpt
      ? rawBlocks.slice(1)
      : rawBlocks;
  let pCount = 0;
  return (
    <div className="text-lg leading-relaxed">
      {blocks.map((block, i) => {
        if (block.type === "h2")
          return (
            <h2
              key={i}
              id={block.id}
              className="text-3xl font-bold mt-12 mb-4 leading-tight scroll-mt-24"
            >
              {block.text}
            </h2>
          );
        if (block.type === "h3")
          return (
            <h3
              key={i}
              id={block.id}
              className="text-xl font-bold mt-8 mb-3 leading-tight scroll-mt-24"
            >
              {block.text}
            </h3>
          );
        if (block.type === "blockquote")
          return (
            <blockquote
              key={i}
              className="my-8 pl-6 border-l-4 border-accent text-xl italic text-muted-foreground"
            >
              {block.text}
            </blockquote>
          );
        if (block.type === "image")
          return (
            <figure key={i} className="my-8">
              <img src={block.src} alt={block.alt} className="w-full" loading="lazy" />
              {block.alt && (
                <figcaption className="mt-2 text-xs font-mono text-muted-foreground">
                  {block.alt}
                </figcaption>
              )}
            </figure>
          );
        if (block.type === "divider") return <hr key={i} className="my-10 border-foreground/20" />;
        // Paragraph — apply auto-linking before inline markdown
        pCount++;
        const text = entities?.length
          ? autoLinkMarkdown(block.text ?? "", entities)
          : (block.text ?? "");
        const node = (
          <p key={i} className="mb-6">
            {applyInline(text)}
          </p>
        );
        return node;
      })}
    </div>
  );
}
