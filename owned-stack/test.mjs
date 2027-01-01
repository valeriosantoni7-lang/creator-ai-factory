// node test.mjs · real SQL (Node's SQLite), no network, nothing to install
import assert from "node:assert/strict";
import * as core from "./newsletter/core.js";
import { handle } from "./newsletter/http.js";
import { sender } from "./newsletter/send.js";
import { render } from "./newsletter/render.js";
import { open } from "./newsletter/sqlite.js";
import example from "./newsletter/config.example.js";
import { check, page, targets, visible, contrastWithWhite } from "./links/build.mjs";
import { handle as click } from "./links/counter/logic.js";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
const S = "x".repeat(40), DAY = 86400, T0 = 1_800_000_000; let n = 0;
const test = async (name, f) => { try { await f(); n++; console.log("ok  " + name); } catch (e) { console.error("NO  " + name + "\n    " + e.message); process.exitCode = 1; } };
const box = (db) => db.raw.prepare("SELECT * FROM outbox ORDER BY id").all();
const out = (db, now) => sender({ DB: db }, example, now);
const join = async (db, email, now = T0, more = {}) => { await core.subscribe(db, example, { email, name: "Ada", ...more }, now); return db.raw.prepare("SELECT * FROM subscribers WHERE email = ?").get(email); };
const member = async (db, email, now = T0) => { const s = await join(db, email, now); await core.round(db, example, S, out(db, now), now); await core.confirm(db, example, s.id, now); return s; };

await test("sign up, confirm, welcome sequence on the right days", async () => {
  const db = open(), s = await join(db, "ada@example.com"); assert.equal(s.status, "pending");
  await core.round(db, example, S, out(db, T0), T0); assert.equal(box(db).length, 1); assert.match(box(db)[0].text, /\/confirm\?s=/);
  await core.round(db, example, S, out(db, T0 + 9 * DAY), T0 + 9 * DAY); assert.equal(box(db).length, 1, "nothing before the confirmation");
  await core.confirm(db, example, s.id, T0 + 60); await core.round(db, example, S, out(db, T0 + 60), T0 + 60); assert.deepEqual(box(db).map((m) => m.subject).slice(1), ["Here is your guide"]);
  await core.round(db, example, S, out(db, T0 + 2 * DAY), T0 + 2 * DAY); assert.equal(box(db).length, 2);
  await core.round(db, example, S, out(db, T0 + 3 * DAY + 60), T0 + 3 * DAY + 60); assert.equal(box(db)[2].subject, "Two free tools");
});
await test("every email has address, unsubscribe link and one-click headers", async () => {
  const db = open(); await member(db, "ada@example.com"); await core.round(db, example, S, out(db, T0), T0); const m = box(db)[1], h = JSON.parse(m.headers);
  assert.ok(m.text.includes(example.address) && m.html.includes(example.address)); assert.match(h["List-Unsubscribe"], /^<https:\/\/.+\/leave\?s=.+>$/); assert.equal(h["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});
await test("leaving stops everything; coming back needs a new confirmation", async () => {
  const db = open(), s = await member(db, "ada@example.com"); await core.leave(db, s.id, T0 + 10); await core.round(db, example, S, out(db, T0 + 9 * DAY), T0 + 9 * DAY); assert.equal(box(db).length, 1);
  await join(db, "ada@example.com", T0 + 10 * DAY); await core.round(db, example, S, out(db, T0 + 10 * DAY), T0 + 10 * DAY); assert.equal(box(db).length, 2);
  await core.confirm(db, example, s.id, T0 + 10 * DAY); await core.round(db, example, S, out(db, T0 + 10 * DAY), T0 + 10 * DAY); assert.equal(box(db)[2].subject, "Here is your guide");
});
await test("the form never says who is on the list, and sends one confirmation a day at most", async () => {
  const db = open(); await member(db, "ada@example.com");
  assert.deepEqual(await core.subscribe(db, example, { email: "ada@example.com" }, T0), { ok: true }); assert.deepEqual(await core.subscribe(db, example, { email: "new@example.com" }, T0), { ok: true });
  for (let i = 1; i < 20; i++) await core.subscribe(db, example, { email: "new@example.com" }, T0 + i * 60);
  assert.equal(db.raw.prepare("SELECT COUNT(*) c FROM deliveries WHERE message LIKE 'confirm:%'").get().c, 2);
});
await test("a web address in the name never reaches an email", async () => {
  const db = open(); await join(db, "victim@example.com", T0, { name: "Win [here](https://evil.example) www.evil.example <b>" }); await core.round(db, example, S, out(db, T0), T0);
  assert.ok(!/evil\.example|<b>/.test(box(db)[0].text + box(db)[0].html)); assert.equal(core.cleanName("D'Angelo Müller-Rossi"), "D'Angelo Müller-Rossi");
});
await test("wrong addresses and bots are ignored", async () => {
  const db = open(); for (const e of ["", "a@b", "a b@c.ch", "a@b.ch,c@d.ch", "<x@y.ch>", "x".repeat(250) + "@y.ch"]) assert.equal((await core.subscribe(db, example, { email: e }, T0)).ok, false, e);
  await core.subscribe(db, example, { email: "bot@example.com", website: "x" }, T0); assert.equal(db.raw.prepare("SELECT COUNT(*) c FROM subscribers").get().c, 0);
});
await test("signed links: another person's or a changed link does nothing", async () => {
  const a = await core.sign(S, "leave", "1"); assert.ok(await core.verify(S, "leave", "1", a)); for (const [x, i, t] of [["leave", "2", a], ["confirm", "1", a], ["leave", "1", a.slice(1)], ["leave", "1", ""], ["leave", "1", null], ["leave", "1", "%%"]]) assert.equal(await core.verify(S, x, i, t), false);
});
await test("two rounds at the same time never send twice", async () => {
  const db = open(); for (let i = 0; i < 20; i++) await join(db, `p${i}@example.com`); const got = [], slow = async (m) => { await new Promise((r) => setTimeout(r, 1)); got.push(m.to); };
  await Promise.all([core.round(db, example, S, slow, T0), core.round(db, example, S, slow, T0), core.round(db, example, S, slow, T0)]); assert.equal(got.length, 20); assert.equal(new Set(got).size, 20);
});
await test("refused: tried again later; dead address: stopped; unknown outcome: never repeated", async () => {
  const fail = (o) => async () => { throw Object.assign(new Error("x"), o); }, st = (db) => db.raw.prepare("SELECT status, tries FROM deliveries ORDER BY id").get();
  let db = open(); await join(db, "a@example.com"); for (const d of [0, 601, 2500]) await core.round(db, example, S, fail({ retry: true }), T0 + d); assert.deepEqual({ ...st(db) }, { status: "failed", tries: 3 });
  db = open(); await member(db, "a@example.com"); await core.round(db, example, S, fail({ permanent: true }), T0); assert.equal(db.raw.prepare("SELECT status FROM subscribers").get().status, "bounced"); await core.round(db, example, S, out(db, T0 + 9 * DAY), T0 + 9 * DAY); assert.equal(box(db).length, 1);
  db = open(); await join(db, "a@example.com"); await core.round(db, example, S, fail({}), T0); await core.round(db, example, S, out(db, T0 + 50), T0 + 50); assert.equal(box(db).length, 0); assert.equal(st(db).status, "unsure");
});
await test("a round that died half way is not repeated", async () => {
  const db = open(); await join(db, "a@example.com"); db.raw.exec(`UPDATE deliveries SET status = 'sending', tried_at = ${T0}`); const r = await core.round(db, example, S, out(db, T0 + 1000), T0 + 1000); assert.equal(r.unsure, 1); assert.equal(box(db).length, 0);
});
await test("when the provider is down the round stops after three", async () => {
  const db = open(); for (let i = 0; i < 10; i++) await join(db, `p${i}@example.com`); let calls = 0; await core.round(db, example, S, async () => { calls++; throw Object.assign(new Error("down"), { retry: true }); }, T0); assert.equal(calls, 3);
  assert.equal(db.raw.prepare("SELECT COUNT(*) c FROM deliveries WHERE status = 'queued'").get().c, 10);
});
await test("a plan or limit problem never marks people as dead addresses and loses no email", async () => {
  const db = open(); for (let i = 0; i < 5; i++) await join(db, `p${i}@example.com`);
  const env = { DB: db, MODE: "live", EMAIL: { send: async () => { throw Object.assign(new Error("plan"), { code: "E_RECIPIENT_PLAN_RESTRICTED" }); } } };
  for (let i = 0; i < 6; i++) assert.equal((await core.round(db, example, S, sender(env, example, T0), T0 + i * 600)).held, "E_RECIPIENT_PLAN_RESTRICTED");
  assert.equal(db.raw.prepare("SELECT COUNT(*) c FROM subscribers WHERE status = 'pending'").get().c, 5); await core.round(db, example, S, out(db, T0 + DAY), T0 + DAY); assert.equal(box(db).length, 5);
  env.EMAIL.send = async () => { throw Object.assign(new Error("x"), { code: "E_RECIPIENT_SUPPRESSED" }); }; const s = await join(db, "dead@example.com"); await core.round(db, example, S, sender(env, example, T0), T0); assert.equal(db.raw.prepare("SELECT status FROM subscribers WHERE id = ?").get(s.id).status, "bounced");
});
await test("live without a provider refuses to start", async () => assert.throws(() => sender({ MODE: "live" }, example, T0)));
await test("writing to everybody: only after approval, only to who confirmed, only once", async () => {
  const db = open(); await member(db, "a@example.com"); await member(db, "b@example.com"); await join(db, "c@example.com", T0); await core.round(db, example, S, out(db, T0), T0); const before = box(db).length;
  assert.ok(await core.draft(db, { id: "january", subject: "News", text: "Hi {{name|there}}" }, T0)); await core.round(db, example, S, out(db, T0), T0); assert.equal(box(db).length, before);
  assert.equal(await core.approve(db, "january", T0), 2); assert.equal(await core.approve(db, "january", T0), null); assert.equal(await core.draft(db, { id: "january", subject: "Changed", text: "x" }, T0), false);
  await core.round(db, example, S, out(db, T0), T0); assert.deepEqual(box(db).slice(before).map((m) => [m.recipient, m.subject]), [["a@example.com", "News"], ["b@example.com", "News"]]);
});
await test("erasing a person leaves nothing", async () => {
  const db = open(); await member(db, "a@example.com"); await core.round(db, example, S, out(db, T0), T0); await core.erase(db, "A@example.com "); for (const t of ["subscribers", "deliveries", "outbox"]) assert.equal(db.raw.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c, 0, t);
});
await test("web side: scanners do not confirm, other sites cannot use the form, admin is closed", async () => {
  const db = open(), env = { DB: db, SECRET: S, ADMIN_KEY: "k".repeat(40) }, go = (p, o) => handle(new Request(example.base + p, o), env, example), site = { Origin: example.sites[0], "Content-Type": "application/json" };
  assert.equal((await go("/subscribe", { method: "POST", headers: { ...site, Origin: "https://evil.example" }, body: "{}" })).status, 403); assert.equal((await go("/subscribe", { method: "POST", headers: site, body: "{" })).status, 400);
  assert.equal((await go("/subscribe", { method: "POST", headers: site, body: JSON.stringify({ email: "a@example.com" }) })).status, 200);
  const s = db.raw.prepare("SELECT * FROM subscribers").get(), u = `/confirm?s=${s.id}&t=${await core.sign(S, "confirm", s.id)}`, now = () => db.raw.prepare("SELECT status FROM subscribers").get().status;
  await go(u); assert.equal(now(), "pending"); await go(`/confirm?s=${s.id}&t=wrong`, { method: "POST" }); assert.equal(now(), "pending"); await go(u, { method: "POST" }); assert.equal(now(), "active");
  const l = `/leave?s=${s.id}&t=${await core.sign(S, "leave", s.id)}`; await go(l); assert.equal(now(), "active"); await go(l, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" }); assert.equal(now(), "left");
  for (const h of [{}, { Authorization: "Bearer no" }]) assert.equal((await go("/admin/export", { headers: h })).status, 401); assert.equal((await go("/admin/export", { headers: { Authorization: "Bearer " + env.ADMIN_KEY } })).status, 200);
});
await test("the exported list cannot run formulas", async () => { const db = open(); db.raw.prepare("INSERT INTO subscribers VALUES ('1', '=1+1@example.com', '', 'en', '', 'active', 1, 1, NULL)").run(); assert.ok((await core.exportCsv(db)).includes(`"'=1+1@example.com"`)); });
await test("a broken configuration stops before sending", async () => { assert.ok(core.checkConfig({ ...example, address: "" }, S).length); assert.ok(core.checkConfig(example, "short").length); assert.equal(core.checkConfig(example, S).length, 0); });
await test("text and HTML come from the same source", async () => { const r = render("**A** & [b](https://x.ch/?a=1)\n\n- one\n- two", {}); assert.ok(r.html.includes('<b>A</b> &amp; <a href="https://x.ch/?a=1"') && r.html.includes("<li>one</li>")); assert.ok(r.text.startsWith("A & b: https://x.ch/?a=1"));
  assert.ok(render("[ok](http://localhost:8790/confirm?s=1)", {}).html.includes('<a href="http://localhost:8790/confirm?s=1"')); for (const u of ["javascript:alert(1)", "http://x.ch/", "http://localhost.evil.example/"]) assert.ok(!render(`[no](${u})`, {}).html.includes("<a "), u); });

const L = JSON.parse(fs.readFileSync(new URL("./links/links.example.json", import.meta.url)));
await test("links: page without scripts, escaped, with dated links only on their days", async () => {
  assert.deepEqual(check(L), []); const h = page({ ...L, name: '<img onerror="x">' }, "2027-01-01"); assert.ok(!/<script|<img onerror/i.test(h)); assert.ok(!h.includes("Launch week")); assert.ok(page(L, "2030-01-12").includes("Launch week"));
  assert.deepEqual([visible({ from: "2030-01-10", until: "2030-01-17" }, "2030-01-17"), visible({ until: "2030-01-17" }, "2030-01-18")], [true, false]);
});
await test("links: mistakes are refused before publishing", async () => { const bad = check({ name: "x", accent: "#FFDD00", sections: [{ links: [{ id: "a", label: "a", url: "javascript:alert(1)" }, { id: "a", label: "b", url: "https://x.ch" }] }] }); assert.equal(bad.length, 3, bad.join(" | ")); assert.ok(contrastWithWhite("#C81E28") > 4.5); });
await test("counter: counts people, not previews; sends only to known addresses; works even if the database is down", async () => {
  const raw = new DatabaseSync(":memory:"); raw.exec(fs.readFileSync(new URL("./links/counter/schema.sql", import.meta.url), "utf8")); const wait = [], ctx = { waitUntil: (p) => wait.push(p) };
  const DB = { prepare: (q) => ({ bind: (...a) => ({ run: async () => raw.prepare(q).run(...a), all: async () => ({ results: raw.prepare(q).all(...a) }) }) }) }, env = { DB, STATS_KEY: "k".repeat(32) }, t = targets(L);
  const go = (p, h = {}, e = env) => click(new Request("https://go.example.com" + p, { headers: { "User-Agent": "Mozilla/5.0", ...h } }), e, ctx, t); const r = await go("/guide"); assert.equal(r.status, 302); assert.equal(r.headers.get("Location"), "https://example.com/guide");
  await go("/guide"); await go("/guide", { "User-Agent": "WhatsApp/2" }); await go("/guide", { "Sec-Purpose": "prefetch" }); await Promise.all(wait); assert.equal(raw.prepare("SELECT clicks FROM clicks").get().clicks, 2);
  assert.equal((await go("/https://evil.example")).status, 404); assert.equal((await go("/constructor")).status, 404); assert.equal((await go("/stats")).status, 401); assert.equal((await (await go("/stats", { Authorization: "Bearer " + env.STATS_KEY })).json()).links[0].clicks, 2);
  const broken = { DB: { prepare: () => ({ bind: () => ({ run: async () => { throw new Error("down"); } }) }) } }; console.error = () => {}; assert.equal((await go("/guide", {}, broken)).status, 302);
});
console.log(`\n${n} tests passed`);
