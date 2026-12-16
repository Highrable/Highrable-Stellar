"use client";

/**
 * RichText: shows long text (job descriptions, proposals, posts, bios) in the
 * page's body style. Plain text (everything saved today) shows exactly as
 * typed, line breaks kept. Formatted text keeps only bold, italic, underline,
 * paragraphs, line breaks and `http(s)` links; everything else is dropped.
 *
 * Safety: the content is parsed into React elements, never injected as HTML,
 * so pasted scripts, styles and event handlers can't run. Links to other sites
 * open in a new tab with `rel="noopener nofollow ugc"`.
 *
 * Use `clampLines` in feed cards to cut long text with a "See More" button.
 * No library RichTextEditor: decided in Step 5 to keep the existing Quill
 * editor (ui-customs/rich-text-editor, agreement terms only) and restyle it
 * with tokens, since a new editor would change how text is saved.
 */

import { useLayoutEffect, useRef, useState } from "react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

type TAllowedTag = "p" | "br" | "strong" | "em" | "u" | "a";

const TAG_ALIASES: Record<string, TAllowedTag> = {
  p: "p",
  div: "p",
  br: "br",
  strong: "strong",
  b: "strong",
  em: "em",
  i: "em",
  u: "u",
  a: "a",
};

/** Elements whose content is dropped entirely, not just their tags. */
const DROP_WITH_CONTENT = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "template",
  "svg",
  "math",
]);

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const point =
        code[1] === "x" || code[1] === "X"
          ? Number.parseInt(code.slice(2), 16)
          : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff
        ? String.fromCodePoint(point)
        : "";
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Returns the href only when it is an absolute http(s) URL. */
export function safeHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(decodeEntities(raw.trim()));
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

interface INode {
  readonly tag: TAllowedTag | "root";
  readonly href?: string | null;
  readonly children: (INode | string)[];
}

const TOKEN =
  /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>|[^<]+|</;

function parse(html: string): INode {
  const root: INode = { tag: "root", children: [] };
  const stack: INode[] = [root];
  let dropDepth = 0;
  let dropTag = "";
  let rest = html;

  while (rest.length > 0) {
    const match = TOKEN.exec(rest);
    if (!match || match.index !== 0) {
      // Unparseable remainder: keep it as text.
      stack[stack.length - 1]!.children.push(decodeEntities(rest));
      break;
    }
    const token = match[0];
    rest = rest.slice(token.length);
    if (token.startsWith("<!--")) continue;

    const name = match[1]?.toLowerCase();
    if (!name) {
      if (dropDepth === 0) stack[stack.length - 1]!.children.push(decodeEntities(token));
      continue;
    }
    const closing = token.startsWith("</");

    if (dropDepth > 0) {
      if (name === dropTag) dropDepth += closing ? -1 : 1;
      continue;
    }
    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !token.endsWith("/>")) {
        dropDepth = 1;
        dropTag = name;
      }
      continue;
    }

    const tag = TAG_ALIASES[name];
    if (!tag) continue; // Unknown tag: drop the tag, keep its text.
    if (tag === "br") {
      if (!closing) stack[stack.length - 1]!.children.push({ tag: "br", children: [] });
      continue;
    }
    if (closing) {
      const openIndex = stack.map((node) => node.tag).lastIndexOf(tag);
      if (openIndex > 0) stack.length = openIndex;
      continue;
    }
    const hrefMatch =
      tag === "a"
        ? /\shref\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(match[2] ?? "")
        : null;
    const node: INode = {
      tag,
      href: tag === "a" ? safeHref(hrefMatch?.[2] ?? hrefMatch?.[3] ?? hrefMatch?.[4]) : undefined,
      children: [],
    };
    stack[stack.length - 1]!.children.push(node);
    stack.push(node);
  }
  return root;
}

function render(node: INode | string, key: number): ReactNode {
  if (typeof node === "string") return node;
  const children = node.children.map(render);
  switch (node.tag) {
    case "root":
      return children;
    case "br":
      return <br key={key} />;
    case "p":
      return <p key={key}>{children}</p>;
    case "strong":
      return <strong key={key}>{children}</strong>;
    case "em":
      return <em key={key}>{children}</em>;
    case "u":
      return <u key={key}>{children}</u>;
    case "a":
      return node.href ? (
        <a key={key} href={node.href} target="_blank" rel="noopener nofollow ugc">
          {children}
        </a>
      ) : (
        <span key={key}>{children}</span>
      );
  }
}

const looksLikeHtml = (content: string) => /<\/?(p|br|div|strong|b|em|i|u|a)\b/i.test(content);

interface IRichTextProps {
  /** The saved text: plain text, or HTML from the RichTextEditor. */
  readonly content: string | null | undefined;
  /** Cut after this many lines with a "See More" button (feed cards use 5). */
  readonly clampLines?: number;
  readonly className?: string;
}

export function RichText({ content, clampLines, className }: IRichTextProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !clampLines || expanded) return;
    setOverflowing(element.scrollHeight > element.clientHeight + 1);
  }, [content, clampLines, expanded]);

  if (!content?.trim()) return null;
  const isHtml = looksLikeHtml(content);
  const clamped = Boolean(clampLines) && !expanded;

  return (
    <div className={className}>
      <div
        ref={ref}
        style={clamped ? { WebkitLineClamp: clampLines } : undefined}
        className={cn(
          "text-body wrap-anywhere text-ink",
          "[&_p]:mt-0 [&_p]:mb-2.5 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_u]:underline-offset-3",
          "[&_a]:font-medium [&_a]:text-accent-text [&_a]:underline [&_a]:decoration-1 [&_a]:underline-offset-3 [&_a:hover]:decoration-2",
          "[&_a:focus-visible]:rounded-[2px] [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-focus",
          !isHtml && "whitespace-pre-wrap",
          clamped && "[display:-webkit-box] overflow-hidden [-webkit-box-orient:vertical]",
        )}
      >
        {isHtml ? render(parse(content), 0) : content}
      </div>
      {clamped && overflowing ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="mt-1 p-0 text-body-sm font-semibold text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          See More
        </button>
      ) : null}
    </div>
  );
}
