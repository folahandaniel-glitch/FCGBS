import "server-only";
import { param, sql as d, type SQL, type SQLChunk } from "drizzle-orm";
import { getDb, type Executor } from "./db";

/**
 * A small tagged-template SQL helper over the app's own Drizzle handle, for services whose queries are
 * clearer in SQL (Messages). Values are always bound as parameters; nested `q` fragments are inlined;
 * `q.json()` binds JSON; `q.values()` builds a multi-row VALUES list. Works on node-postgres in production
 * and on PGlite in tests, because it goes through `db.execute`.
 */
// Rows of hand-written SQL are dynamic by nature; callers cast the fields they use.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Rows<T = Record<string, any>> = T[] & { count: number };

class Json { constructor(public v: unknown) {} }

export class Q implements PromiseLike<Rows> {
  constructor(private readonly strings: readonly string[], private readonly vals: unknown[], private readonly db?: Executor) {}

  toSQL(): SQL {
    const chunks: SQLChunk[] = [];
    this.strings.forEach((s, i) => {
      chunks.push(d.raw(s));
      if (i >= this.vals.length) return;
      const v = this.vals[i];
      if (v instanceof Q) chunks.push(v.toSQL());
      else if (v instanceof Json) chunks.push(d`${param(JSON.stringify(v.v))}::jsonb`);
      else chunks.push(param(v === undefined ? null : v));
    });
    return d.join(chunks, d.raw(""));
  }

  async run(): Promise<Rows> {
    const r = (await (this.db ?? getDb()).execute(this.toSQL())) as unknown as { rows: Rows; rowCount?: number | null; affectedRows?: number };
    const rows = (r.rows ?? []) as Rows;
    rows.count = r.rowCount ?? r.affectedRows ?? rows.length;
    return rows;
  }

  then<A = Rows, B = never>(ok?: ((v: Rows) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.run().then(ok, bad);
  }
}

type Tag = ((s: TemplateStringsArray, ...v: unknown[]) => Q) & {
  json: (v: unknown) => Json;
  values: (rows: Record<string, unknown>[], cols: string[]) => Q;
};

export const q: Tag = Object.assign((s: TemplateStringsArray, ...v: unknown[]) => new Q(s, v), {
  json: (v: unknown) => new Json(v),
  values: (rows: Record<string, unknown>[], cols: string[]) => {
    // Builds: (c1, c2) VALUES ($1, $2), ($3, $4) …
    const strings: string[] = [];
    const vals: unknown[] = [];
    let lead = `(${cols.join(", ")}) VALUES (`;
    rows.forEach((r, i) => {
      cols.forEach((c, j) => {
        strings.push(lead);
        vals.push(r[c]);
        lead = j < cols.length - 1 ? ", " : i < rows.length - 1 ? "), (" : "";
      });
    });
    strings.push(")");
    return new Q(strings, vals);
  },
});

/** Raw bytes from either driver (Buffer from node-postgres, Uint8Array from PGlite). */
export const bytes = (v: unknown) => (Buffer.isBuffer(v) ? v : Buffer.from(v as Uint8Array));
