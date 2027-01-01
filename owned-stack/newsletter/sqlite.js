// D1's interface on top of Node's own SQLite (Node 22.5 or later): the tests and the local copy run the real queries.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
export function open(file = ":memory:") {
  const raw = new DatabaseSync(file); raw.exec("PRAGMA foreign_keys = ON"); raw.exec(fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { raw.prepare(sql).run(...args); return { success: true }; },
    now: () => raw.prepare(sql).run(...args),
  });
  return { raw, prepare: (sql) => wrap(sql), batch: async (list) => { raw.exec("BEGIN"); try { for (const s of list) s.now(); raw.exec("COMMIT"); } catch (e) { raw.exec("ROLLBACK"); throw e; } } };
}
