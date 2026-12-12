/**
 * Reads the React Server Components payload ("flight" data) that Next.js embeds in every prerendered page, to recover
 * the exact props each client component was rendered with (the header's menu, the room carousel's rooms, the forms'
 * labels…). The WordPress version mounts the same components with the same props.
 */

type Row = { kind: "json"; value: unknown } | { kind: "import"; name: string } | { kind: "text"; value: string };

/** The payload, joined from the `self.__next_f.push([1, "…"])` calls of a prerendered page. */
export function flightFromHtml(html: string): string {
  const parts: string[] = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  for (let m; (m = re.exec(html)); ) parts.push(JSON.parse(`"${m[1]}"`) as string);
  return parts.join("");
}

function parseRows(data: string): Map<string, Row> {
  const buf = Buffer.from(data, "utf8");
  const rows = new Map<string, Row>();
  let i = 0;
  const readUntil = (ch: number) => {
    const j = buf.indexOf(ch, i);
    const end = j === -1 ? buf.length : j;
    const s = buf.subarray(i, end).toString("utf8");
    i = end + 1;
    return s;
  };
  while (i < buf.length) {
    const id = readUntil(0x3a /* : */);
    if (!/^[0-9a-f]+$/.test(id)) {
      // not a row (stray newline): skip to the next line
      readUntil(0x0a);
      continue;
    }
    const tag = String.fromCharCode(buf[i]);
    if (tag === "T") {
      i++;
      const len = parseInt(readUntil(0x2c /* , */), 16);
      rows.set(id, { kind: "text", value: buf.subarray(i, i + len).toString("utf8") });
      i += len;
      continue;
    }
    if (tag === "I") {
      i++;
      const arr = JSON.parse(readUntil(0x0a)) as unknown[];
      rows.set(id, { kind: "import", name: String(arr[2] ?? "") });
      continue;
    }
    if (/[A-Z]/.test(tag) && tag !== "T" && tag !== "I") {
      // hints and other markers (H, X, C…): not needed
      i++;
      readUntil(0x0a);
      continue;
    }
    const line = readUntil(0x0a);
    try {
      rows.set(id, { kind: "json", value: JSON.parse(line) });
    } catch {
      /* ignore */
    }
  }
  return rows;
}

const isElement = (v: unknown): v is [string, unknown, unknown, Record<string, unknown>] =>
  Array.isArray(v) && v.length === 4 && v[0] === "$" && typeof v[1] === "string";

export type ClientUse = { name: string; props: Record<string, unknown> };

export class Flight {
  rows: Map<string, Row>;
  constructor(html: string) {
    this.rows = parseRows(flightFromHtml(html));
  }

  /** Name of the client component a "$L…" reference points to. */
  componentName(ref: string): string | null {
    const row = this.rows.get(ref.replace(/^\$L/, ""));
    if (!row || row.kind !== "import") return null;
    let name = row.name;
    if (name.startsWith("$")) {
      const r = this.rows.get(name.slice(1));
      if (r && r.kind === "json" && typeof r.value === "string") name = r.value;
    }
    return name;
  }

  private rowValue(id: string): unknown {
    const r = this.rows.get(id);
    if (!r) return undefined;
    return r.kind === "json" ? r.value : r.kind === "text" ? r.value : undefined;
  }

  /** Deeply resolves "$…" references inside a value (props). */
  resolve(v: unknown, depth = 0): unknown {
    if (depth > 60) return v;
    if (typeof v === "string") {
      if (v.startsWith("$$")) return v.slice(1);
      if (v === "$undefined") return undefined;
      const m = /^\$([0-9a-f]+)((?::[^:]+)*)$/.exec(v);
      if (m) {
        let cur: unknown = this.rowValue(m[1]);
        for (const seg of m[2].split(":").filter(Boolean)) {
          if (isElement(cur) && seg === "props") cur = cur[3];
          else if (isElement(cur) && seg === "type") cur = cur[1];
          else if (cur && typeof cur === "object") cur = (cur as Record<string, unknown>)[seg];
          else cur = undefined;
          if (typeof cur === "string" && cur.startsWith("$") && !cur.startsWith("$L")) cur = this.resolve(cur, depth + 1);
        }
        return this.resolve(cur, depth + 1);
      }
      return v;
    }
    if (Array.isArray(v)) return v.map((x) => this.resolve(x, depth + 1));
    if (v && typeof v === "object") {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        const r = this.resolve(x, depth + 1);
        if (r !== undefined) o[k] = r;
      }
      return o;
    }
    return v;
  }

  /** Every use of a client component (in payload order), with its resolved props. */
  uses(names?: string[]): ClientUse[] {
    const out: ClientUse[] = [];
    const ids = [...this.rows.keys()];
    const walk = (v: unknown) => {
      if (isElement(v)) {
        const t = v[1] as string;
        if (t.startsWith("$L")) {
          const name = this.componentName(t);
          if (name && (!names || names.includes(name))) {
            out.push({ name, props: this.resolve(v[3]) as Record<string, unknown> });
          }
        }
        walk(v[3]);
        return;
      }
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    for (const id of ids) {
      const r = this.rows.get(id)!;
      if (r.kind === "json") walk(r.value);
    }
    return out;
  }
}
