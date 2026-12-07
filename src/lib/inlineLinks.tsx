import type { ReactNode } from "react";
import { allowedExternalHosts } from "@/cms/links";
import type { Locale } from "@/lib/i18n";

/**
 * Answers in the FAQ are plain text with one optional bit of markup: a link written as [text](https://…).
 * Editors can use it in the CMS answer field, the code-side FAQ uses it for the hotel's Google Maps link (CH-062).
 * Only https links to the approved hosts (see allowedExternalHosts) become links; anything else stays visible text, so
 * a typo or a pasted address can never turn into an arbitrary link.
 */
const LINK = /\[([^\]\n]{1,120})\]\((https:\/\/[^\s)]{1,500})\)/g;

type Part = string | { text: string; href: string };

function approved(href: string): boolean {
  try {
    const u = new URL(href);
    return u.protocol === "https:" && !u.username && !u.password && (allowedExternalHosts as readonly string[]).includes(u.hostname);
  } catch {
    return false;
  }
}

export function parseInline(value: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of value.matchAll(LINK)) {
    if (m.index! > last) parts.push(value.slice(last, m.index));
    parts.push(approved(m[2]) ? { text: m[1], href: m[2] } : m[0]);
    last = m.index! + m[0].length;
  }
  if (last < value.length) parts.push(value.slice(last));
  return parts;
}

/** The answer without markup: link text only. Used for structured data (FAQPage JSON-LD). */
export const plainText = (value: string): string => parseInline(value).map((p) => (typeof p === "string" ? p : p.text)).join("");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The answer as HTML (WordPress / Elementor accordion). Text is escaped; links open in a new tab. */
export const toHtml = (value: string, newTab = "opens in a new tab"): string =>
  parseInline(value)
    .map((p) => (typeof p === "string" ? esc(p) : `<a href="${esc(p.href)}" target="_blank" rel="noopener noreferrer">${esc(p.text)}<span class="screen-reader-text"> (${esc(newTab)})</span></a>`))
    .join("");

const NEW_TAB: Record<Locale, string> = { en: "opens in a new tab", bs: "otvara se u novom prozoru" };

/** The answer as React nodes: links are real anchors, opened in a new tab, announced as such to screen readers. */
export function InlineText({ value, locale }: { value: string; locale: Locale }): ReactNode {
  return parseInline(value).map((p, i) =>
    typeof p === "string" ? (
      p
    ) : (
      <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="font-medium underline decoration-1 underline-offset-4 transition-opacity hover:opacity-70">
        {p.text}
        <span className="sr-only"> ({NEW_TAB[locale]})</span>
      </a>
    ),
  );
}
