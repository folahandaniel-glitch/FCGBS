import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { setDb, type DB } from "@/server/db";
import { bytes, q } from "@/server/raw-sql";

describe("raw SQL helper", () => {
  it("binds values, arrays, JSON, fragments and multi-row inserts", async () => {
    const client = await PGlite.create();
    setDb(drizzle(client) as unknown as DB);
    await q`CREATE TABLE t (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), n int, tags uuid[] NOT NULL DEFAULT '{}', meta jsonb, data bytea, at timestamptz)`;
    const ids = ["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"];
    const ins = await q`INSERT INTO t ${q.values([{ n: 1, tags: ids, meta: null }, { n: 2, tags: [], meta: null }], ["n", "tags", "meta"])}`;
    expect(ins.count).toBe(2);
    await q`UPDATE t SET meta = ${q.json({ kind: "class", classId: ids[0] })}, data = ${Buffer.from([1, 2, 3])}, at = ${new Date("2026-01-01T00:00:00Z")} WHERE n = ${1}`;
    const on = true;
    const rows = await q`SELECT n, tags, meta, data, at FROM t WHERE ${ids[1]}::uuid = ANY(tags) ${on ? q`AND n > ${0}` : q``} AND (${false} OR meta->>'kind' = 'class')`;
    expect(rows).toHaveLength(1);
    expect(rows[0].n).toBe(1);
    expect(rows[0].tags).toEqual(ids);
    expect(rows[0].meta).toEqual({ kind: "class", classId: ids[0] });
    expect([...bytes(rows[0].data)]).toEqual([1, 2, 3]);
    expect(new Date(rows[0].at).toISOString()).toBe("2026-01-01T00:00:00.000Z");
    const any = await q`SELECT count(*)::int AS c FROM t WHERE n = ANY(${[1, 2]})`;
    expect(any[0].c).toBe(2);
    await client.close();
  });
});
