/**
 * Turns the HTML that Next.js prerendered for a page into Elementor (free) data, element by element, keeping the
 * exact class names so the compiled Tailwind CSS of the Next.js site styles WordPress identically:
 *   - a block of text (headings, paragraphs, lists, links…) becomes a Text Editor widget holding that same HTML;
 *   - a photograph becomes an Image widget (the photo is chosen in the Media Library);
 *   - a layout box (div, section…) becomes a Container with the same classes;
 *   - decoration without text (gradients, hairlines, map frames) becomes an HTML widget;
 *   - interactive parts (booking bar, room carousel, forms…) become an HTML widget that the theme's script mounts
 *     with the original React component ("island").
 * Motion's "before the animation" inline styles become classes that the theme's script animates the same way.
 */
import { createHash } from "node:crypto";
import type { Element as HElement, Node as HNode } from "happy-dom";

export type ElNode = {
  id: string;
  elType: "container" | "widget";
  widgetType?: string;
  isInner?: boolean;
  settings: Record<string, unknown>;
  elements: ElNode[];
};

export type Island = { name: string; props: Record<string, unknown> };

export type ConvertContext = {
  /** Next.js path (with locale) → "hc-page://key#hash" or null if unknown. */
  link: (href: string) => string | null;
  /** Called for every photo: returns the media path ("images/x.jpg") for a Next.js image URL. */
  media: (src: string, alt: string) => string | null;
  /** Records how Next.js offers a photo (its `sizes`, or its fixed width) and returns the key of that record. */
  imageSizes: (img: HElement) => string;
  /** Decides whether an element is the root of an interactive island, and with which props. */
  island: (el: HElement) => Island | null;
  /** Inline styles turned into classes are collected here (class → declarations). */
  css: Map<string, string>;
  /** Paths that could not be mapped (reported by the build). */
  warnings: string[];
  /** Seed for stable element ids. */
  seed: string;
};

const TEXT_TAGS = new Set(
  "span a em strong b i u s br small sup sub abbr time p ul ol li h1 h2 h3 h4 h5 h6 dl dt dd blockquote q cite code mark del ins figcaption address details summary hr svg path line polyline polygon circle rect g wbr".split(
    " ",
  ),
);
const CONTAINER_TAGS = new Set(["section", "header", "footer", "article", "aside", "nav", "main"]);

let counter = 0;
function newId(ctx: ConvertContext): string {
  counter++;
  return createHash("sha1").update(`${ctx.seed}:${counter}`).digest("hex").slice(0, 7);
}
export function resetIds() {
  counter = 0;
}

const isEl = (n: HNode): n is HElement => n.nodeType === 1;
const textOf = (n: HNode) => (n.textContent ?? "").replace(/\s+/g, " ").trim();

/** Motion's initial inline styles → classes (and the rest of the style, if any). */
export function motionClasses(style: string): { classes: string[]; vars: string[]; rest: string } {
  const decl = style
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf(":");
      return [s.slice(0, i).trim(), s.slice(i + 1).trim()] as const;
    });
  const get = (k: string) => decl.find(([p]) => p === k)?.[1];
  const has = (k: string) => decl.some(([p]) => p === k);
  const classes: string[] = [];
  const vars: string[] = [];
  const used = new Set<string>();
  const opacity = get("opacity");
  const transform = get("transform");
  const clip = get("clip-path");

  if (transform !== undefined) {
    used.add("transform");
    if (transform === "none") {
      /* parallax wrapper at rest */
    } else {
      let m: RegExpExecArray | null;
      if ((m = /^translateY\((-?[\d.]+)%\)$/.exec(transform)) && Math.abs(parseFloat(m[1])) >= 100) {
        classes.push("hc-a-line");
        if (m[1] !== "108") vars.push(`--hc-y:${m[1]}%`);
      } else if ((m = /^translateY\((-?[\d.]+)px\)$/.exec(transform))) {
        classes.push("hc-a-fade");
        if (m[1] !== "14") vars.push(`--hc-y:${m[1]}px`);
      } else if ((m = /^scale\(([\d.]+)\)$/.exec(transform))) {
        classes.push("hc-a-zoom");
        vars.push(`--hc-s:${m[1]}`);
      } else if ((m = /^translateY\((-?[\d.]+)(px|%)\) scale\(([\d.]+)\)$/.exec(transform))) {
        classes.push("hc-a-zoom");
        vars.push(`--hc-s:${m[3]}`, `--hc-y:${m[1]}${m[2]}`);
      } else {
        used.delete("transform");
      }
    }
  }
  if (opacity !== undefined && (opacity === "0" || opacity === "1")) {
    used.add("opacity");
    if (opacity === "0") {
      if (!classes.includes("hc-a-fade")) classes.push("hc-a-o");
    }
  }
  if (clip !== undefined && /^inset\(/.test(clip)) {
    used.add("clip-path");
    classes.push("hc-a-clip");
    vars.push(`--hc-clip:${clip}`);
  }
  if (classes.length || used.size) {
    const rest = decl
      .filter(([p]) => !used.has(p))
      .map(([p, v]) => `${p}:${v}`)
      .join(";");
    return { classes, vars, rest };
  }
  return { classes: [], vars: [], rest: style };
  void has;
}

/** A class holding these declarations (inline styles cannot be set on Elementor elements in the free version). */
function styleClass(ctx: ConvertContext, decls: string): string {
  const clean = decls.replace(/;+$/, "");
  const name = "hcs-" + createHash("sha1").update(clean).digest("hex").slice(0, 8);
  ctx.css.set(name, clean);
  return name;
}

/** Classes for an element that becomes an Elementor container or image (its inline style turned into classes). */
function elementClasses(ctx: ConvertContext, el: HElement): string {
  const cls = (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
  const style = el.getAttribute("style");
  if (style) {
    const m = motionClasses(style);
    cls.push(...m.classes);
    const decls = [...m.vars, ...(m.rest ? [m.rest] : [])].join(";");
    if (decls) cls.push(styleClass(ctx, decls));
  }
  return cls.join(" ");
}

function rewriteLinks(ctx: ConvertContext, root: HElement) {
  const fix = (a: HElement) => {
    const href = a.getAttribute("href");
    if (href && href.startsWith("/")) {
      const to = ctx.link(href);
      if (to) a.setAttribute("href", to);
      else ctx.warnings.push(`link not mapped: ${href}`);
    }
  };
  if (root.tagName === "A") fix(root);
  root.querySelectorAll("a[href]").forEach((a) => fix(a as unknown as HElement));
}

/** HTML of an element for a Text Editor / HTML widget: motion styles → classes, links mapped, React leftovers removed. */
function cleanHtml(ctx: ConvertContext, el: HElement): string {
  const copy = el.cloneNode(true) as HElement;
  const all = [copy, ...(Array.from(copy.querySelectorAll("*")) as unknown as HElement[])];
  for (const e of all) {
    const style = e.getAttribute("style");
    if (style) {
      const m = motionClasses(style);
      if (m.classes.length || m.rest !== style) {
        if (m.classes.length) e.setAttribute("class", [e.getAttribute("class") ?? "", ...m.classes].join(" ").trim());
        const s = [...m.vars, ...(m.rest ? [m.rest] : [])].join(";");
        if (s) e.setAttribute("style", s);
        else e.removeAttribute("style");
      }
    }
    if (e.tagName.toLowerCase() === "img") {
      const p = ctx.media(e.getAttribute("src") ?? "", e.getAttribute("alt") ?? "");
      if (p) e.setAttribute("src", `hc-media://${p}`);
      if (e.getAttribute("srcset")) e.setAttribute("data-hc-sizes", ctx.imageSizes(e));
      e.removeAttribute("srcset");
      e.removeAttribute("sizes");
    }
    // A paragraph of its own stays a box; hc.css unwraps only the bare ones WordPress adds around inline text.
    if (e.tagName.toLowerCase() === "p" && !e.getAttribute("class")) e.setAttribute("class", "hc-p");
    // pathLength-drawn decorative lines start hidden in the prerender ("0 1"): the theme draws them in
    if (e.tagName.toLowerCase() === "path" && e.getAttribute("pathlength") === "1" && e.getAttribute("stroke-dasharray") === "0 1") {
      e.setAttribute("class", [e.getAttribute("class") ?? "", "hc-a-draw"].join(" ").trim());
    }
  }
  rewriteLinks(ctx, copy);
  // React's empty comments between text nodes stay: they keep the text shaped (and wrapped) as on Next.js.
  return copy.outerHTML.replace(/\n+/g, " ");
}

function isTextBlock(el: HElement): boolean {
  if (!textOf(el)) return false;
  for (const d of Array.from(el.querySelectorAll("*")) as unknown as HElement[]) {
    if (!TEXT_TAGS.has(d.tagName.toLowerCase())) return false;
  }
  return true;
}

function isDecoration(el: HElement): boolean {
  if (textOf(el)) return false;
  if (el.tagName === "IMG" || el.querySelector("img")) return false;
  return true;
}

function widget(ctx: ConvertContext, widgetType: string, settings: Record<string, unknown>): ElNode {
  return { id: newId(ctx), elType: "widget", widgetType, settings, elements: [] };
}

function imageWidget(ctx: ConvertContext, img: HElement): ElNode {
  const src = img.getAttribute("src") ?? "";
  const alt = img.getAttribute("alt") ?? "";
  const path = ctx.media(src, alt);
  if (!path) ctx.warnings.push(`image not mapped: ${src}`);
  return widget(ctx, "image", {
    image: { url: path ? `hc-media://${path}` : src, id: "" },
    image_size: "full",
    _css_classes: `hc-img ${img.getAttribute("srcset") ? `hcz-${ctx.imageSizes(img)} ` : ""}${elementClasses(ctx, img)}`.trim(),
  });
}

function islandWidget(ctx: ConvertContext, el: HElement, isl: Island): ElNode {
  const props = JSON.stringify(isl.props).replace(/</g, "\\u003c");
  const html =
    `<div class="hc-island" data-island="${isl.name}">` +
    `<script type="application/json">${props}</script>` +
    cleanHtml(ctx, el) +
    `</div>`;
  return widget(ctx, "html", { html, _css_classes: "hc-c" });
}

export function convertElement(ctx: ConvertContext, el: HElement, inner = true): ElNode {
  const isl = ctx.island(el);
  if (isl) return islandWidget(ctx, el, isl);
  const tag = el.tagName.toLowerCase();
  if (tag === "img") return imageWidget(ctx, el);
  if (tag === "dl" && ctx.seed.startsWith("cafe:")) {
    const row = el.firstElementChild;
    const label = row?.querySelector("dt");
    const hours = row?.querySelector("dd");
    if (!row || !label || !hours || el.children.length !== 1 || row.children.length !== 2 || label.children.length || hours.children.length) {
      throw new Error(`Unexpected café opening hours markup on ${ctx.seed}`);
    }
    return widget(ctx, "hc_cafe_hours", {
      hours_label: textOf(label),
      hours_text: textOf(hours),
      list_classes: elementClasses(ctx, el),
      row_classes: elementClasses(ctx, row as unknown as HElement),
      label_classes: elementClasses(ctx, label as unknown as HElement),
      hours_classes: elementClasses(ctx, hours as unknown as HElement),
      _css_classes: "hc-c",
    });
  }
  // SVG drawings (the spa's circular seal) only work as SVG, never as Elementor containers.
  if (tag === "svg") return widget(ctx, "html", { html: cleanHtml(ctx, el), _css_classes: "hc-c" });
  // Tables, definition lists and accordions keep their own markup, so their child semantics survive and the
  // questions still open and close. A list made only of questions is one text block, so the lines between them stay.
  const kids = (Array.from(el.children) as unknown as HElement[]).filter((k) => !["script", "template", "noscript"].includes(k.tagName.toLowerCase()));
  if (tag === "table" || tag === "dl" || tag === "details" || (kids.length > 0 && kids.every((k) => k.tagName.toLowerCase() === "details")))
    return widget(ctx, "text-editor", { editor: cleanHtml(ctx, el), _css_classes: "hc-c" });
  if (isDecoration(el)) return widget(ctx, "html", { html: cleanHtml(ctx, el), _css_classes: "hc-c" });
  if (isTextBlock(el)) return widget(ctx, "text-editor", { editor: cleanHtml(ctx, el), _css_classes: "hc-c" });

  const settings: Record<string, unknown> = { content_width: "full", css_classes: elementClasses(ctx, el) };
  if (CONTAINER_TAGS.has(tag)) settings.html_tag = tag;
  if (tag === "a") {
    settings.html_tag = "a";
    let href = el.getAttribute("href") ?? "";
    if (href.startsWith("/")) href = ctx.link(href) ?? href;
    settings.link = { url: href, is_external: el.getAttribute("target") === "_blank" ? "on" : "", nofollow: "" };
  }
  const id = el.getAttribute("id");
  if (id) settings._element_id = id;
  // A few elements keep their meaning through Elementor's "CSS classes" only; note the rest for the report.
  if (!CONTAINER_TAGS.has(tag) && !["div", "a"].includes(tag)) settings.css_classes = `${settings.css_classes} hc-was-${tag}`.trim();

  const children: ElNode[] = [];
  for (const n of Array.from(el.childNodes) as unknown as HNode[]) {
    if (isEl(n)) {
      const t = n.tagName.toLowerCase();
      if (t === "script" || t === "template" || t === "noscript") continue;
      children.push(convertElement(ctx, n, true));
    } else if (n.nodeType === 3 && textOf(n)) {
      children.push(widget(ctx, "text-editor", { editor: `<span>${escapeHtml(n.textContent ?? "")}</span>`, _css_classes: "hc-c" }));
    }
  }
  return { id: newId(ctx), elType: "container", isInner: inner, settings, elements: children };
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** All top-level elements of a region (e.g. the children of <main>). */
export function convertChildren(ctx: ConvertContext, parent: HElement): ElNode[] {
  const out: ElNode[] = [];
  for (const n of Array.from(parent.childNodes) as unknown as HNode[]) {
    if (!isEl(n)) continue;
    const t = n.tagName.toLowerCase();
    if (t === "script" || t === "template" || t === "noscript") continue;
    const node = convertElement(ctx, n, false);
    if (node.elType === "widget") {
      // Elementor wants top-level widgets inside a container: a neutral one (display: contents).
      out.push({ id: newId(ctx), elType: "container", isInner: false, settings: { content_width: "full", css_classes: "hc-c" }, elements: [node] });
    } else out.push(node);
  }
  return out;
}

/** Counts widgets by type (for the build report). */
export function census(nodes: ElNode[], acc: Record<string, number> = {}): Record<string, number> {
  for (const n of nodes) {
    const k = n.elType === "container" ? "container" : n.widgetType!;
    acc[k] = (acc[k] ?? 0) + 1;
    census(n.elements, acc);
  }
  return acc;
}
