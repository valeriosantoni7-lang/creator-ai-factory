// The whole mailing list, without any network: the database, the clock and the "send" function come from outside, so all of it is tested.
import { render, TEXTS } from "./render.js";
const DAY = 86400, STUCK = 900, RETRIES = 3, COOLDOWN = DAY;
const enc = new TextEncoder();

// ---- links in emails: signed, so nobody can confirm or remove somebody else
const key = (secret) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function sign(secret, action, id) { return b64(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(`${action}:${id}`))); }
export async function verify(secret, action, id, token) {
  try {
    const raw = Uint8Array.from(atob(String(token).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify("HMAC", await key(secret), raw, enc.encode(`${action}:${id}`));
  } catch { return false; }
}
const link = async (cfg, secret, action, id) => `${cfg.base}/${action}?s=${id}&t=${await sign(secret, action, id)}`;

export function checkConfig(cfg, secret) {
  const bad = [];
  if (!secret || secret.length < 32) bad.push("SECRET must be at least 32 characters");
  if (!cfg.address) bad.push("address is missing: a postal address is required in every email");
  if (!/^https:\/\/[^/]+$|^http:\/\/localhost:\d+$/.test(cfg.base || "")) bad.push("base must be an https origin");
  if (!cfg.languages?.length || cfg.languages.some((l) => !TEXTS[l])) bad.push("languages: add the texts to render.js first");
  const ids = new Set();
  for (const s of cfg.sequence || []) {
    if (ids.has(s.id)) bad.push(`step "${s.id}" appears twice`); ids.add(s.id);
    for (const l of cfg.languages || []) if (!s[l]?.subject || !s[l]?.text) bad.push(`step "${s.id}" has no ${l} version`);
  }
  return bad;
}

// ---- joining and leaving
export const cleanEmail = (v) => { const e = String(v ?? "").trim().toLowerCase(); return e.length <= 254 && /^[^\s@<>"(),:;\\]+@[^\s@<>"(),:;\\]+\.[a-z0-9-]{2,}$/.test(e) ? e : null; };
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// Letters only: otherwise somebody could put a web address in "name" and make your server mail it to a stranger
export const cleanName = (v) => String(v ?? "").normalize("NFC").replace(/[^\p{L}\p{M}' \-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40);

// Always the same answer, so the form never reveals who is on the list
export async function subscribe(db, cfg, input, now) {
  if (input.website) return { ok: true };                     // hidden field: only bots fill it in
  const email = cleanEmail(input.email); if (!email) return { ok: false, error: "email" };
  const lang = cfg.languages.includes(input.lang) ? input.lang : cfg.languages[0], name = cleanName(input.name), source = clean(input.source, 40);
  const old = await db.prepare("SELECT id, status, asked_at FROM subscribers WHERE email = ?").bind(email).first();
  if (old && (old.status === "active" || old.status === "bounced")) return { ok: true };
  if (old && old.status === "pending" && now - old.asked_at < COOLDOWN) return { ok: true };   // no more than one confirmation a day
  const id = old?.id || crypto.randomUUID();
  await db.batch([
    db.prepare("INSERT INTO subscribers (id, email, name, lang, source, status, asked_at) VALUES (?, ?, ?, ?, ?, 'pending', ?) ON CONFLICT (email) DO UPDATE SET status = 'pending', name = excluded.name, lang = excluded.lang, source = excluded.source, asked_at = excluded.asked_at").bind(id, email, name, lang, source, now),
    db.prepare("INSERT OR IGNORE INTO deliveries (subscriber_id, message, due_at) VALUES (?, ?, ?)").bind(id, `confirm:${now}`, now),
  ]);
  return { ok: true };
}

export async function confirm(db, cfg, id, now) {
  const done = await db.prepare("UPDATE subscribers SET status = 'active', confirmed_at = ?, left_at = NULL WHERE id = ? AND status = 'pending' RETURNING id").bind(now, id).first();
  if (!done) return false;
  const steps = (cfg.sequence || []).map((s) => db.prepare("INSERT INTO deliveries (subscriber_id, message, due_at) VALUES (?, ?, ?) ON CONFLICT (subscriber_id, message) DO UPDATE SET status = 'queued', due_at = excluded.due_at, tries = 0 WHERE status = 'cancelled'").bind(id, `step:${s.id}`, now + s.day * DAY));
  if (steps.length) await db.batch(steps);
  return true;
}

export async function leave(db, id, now) {
  await db.batch([
    db.prepare("UPDATE subscribers SET status = 'left', left_at = ? WHERE id = ? AND status IN ('pending', 'active')").bind(now, id),
    db.prepare("UPDATE deliveries SET status = 'cancelled' WHERE subscriber_id = ? AND status = 'queued'").bind(id),
  ]);
}

// Right to erasure: the person and everything about them
export async function erase(db, email) {
  const e = cleanEmail(email); if (!e) return false;
  await db.batch([
    db.prepare("DELETE FROM outbox WHERE recipient = ?").bind(e),
    db.prepare("DELETE FROM deliveries WHERE subscriber_id IN (SELECT id FROM subscribers WHERE email = ?)").bind(e),
    db.prepare("DELETE FROM subscribers WHERE email = ?").bind(e),
  ]);
  return true;
}

// ---- writing one email
export async function compose(cfg, secret, person, message, campaigns = {}) {
  const T = TEXTS[person.lang] || TEXTS[cfg.languages[0]], [kind, ref] = message.split(/:(.*)/s);
  if (kind === "confirm") {
    const url = await link(cfg, secret, "confirm", person.id);
    return { subject: T.confirmSubject, headers: {}, ...render(T.confirm.replace("{{who}}", () => cfg.sender.name).replace("{{url}}", () => url), { name: person.name, accent: cfg.accent, footer: [{ label: cfg.address }], lang: person.lang, title: T.confirmSubject }) };
  }
  const src = kind === "step" ? cfg.sequence.find((s) => s.id === ref)?.[person.lang] : campaigns[ref];
  if (!src) return null;
  const out = await link(cfg, secret, "leave", person.id);
  const footer = [{ label: cfg.address }, { label: T.why }, { label: T.privacy, url: cfg.privacy }, { label: T.leave, url: out }].filter((f) => f.label && (!("url" in f) || f.url));
  return { subject: src.subject, headers: { "List-Unsubscribe": `<${out}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }, ...render(src.text, { name: person.name, accent: cfg.accent, footer, lang: person.lang, title: src.subject }) };
}

// ---- the round: called by the cron
// send(mail) must throw {permanent: true} for a dead address, {retry: true} when nothing was sent and it is safe to try again,
// {hold: true} when the problem is ours (plan, limit, settings): the round stops and nobody loses an email.
// Any other error means "maybe it left": that email is marked "unsure" and never repeated by itself.
export async function round(db, cfg, secret, send, now, batch = 40) {
  const r = { sent: 0, retry: 0, failed: 0, unsure: 0 };
  const stuck = await db.prepare("UPDATE deliveries SET status = 'unsure', error = 'interrupted' WHERE status = 'sending' AND tried_at < ? RETURNING id").bind(now - STUCK).all();
  r.unsure += stuck.results.length;
  const { results } = await db.prepare(`SELECT d.id, d.message, d.tries, s.id AS sid, s.email, s.name, s.lang FROM deliveries d JOIN subscribers s ON s.id = d.subscriber_id
    WHERE d.status = 'queued' AND d.due_at <= ? AND (s.status = 'active' OR (s.status = 'pending' AND d.message LIKE 'confirm:%')) ORDER BY d.due_at, d.id LIMIT ?`).bind(now, batch).all();
  const campaigns = {};
  for (const ref of new Set(results.filter((d) => d.message.startsWith("campaign:")).map((d) => d.message.slice(9)))) campaigns[ref] = await db.prepare("SELECT subject, text FROM campaigns WHERE id = ? AND approved_at IS NOT NULL").bind(ref).first();
  let inARow = 0;
  for (const d of results) {
    if (inARow >= 3) break;                                   // the provider is down: stop and leave the rest for the next round
    // Taking the email before sending it: two rounds at the same time can never send it twice
    const mine = await db.prepare("UPDATE deliveries SET status = 'sending', tried_at = ?, tries = tries + 1 WHERE id = ? AND status = 'queued' RETURNING id").bind(now, d.id).first();
    if (!mine) continue;
    const set = (status, error = null, due = null) => db.prepare("UPDATE deliveries SET status = ?, error = ?, due_at = COALESCE(?, due_at) WHERE id = ?").bind(status, error, due, d.id).run();
    const mail = await compose(cfg, secret, { id: d.sid, name: d.name, lang: d.lang }, d.message, campaigns);
    if (!mail) { await set("failed", "text not found"); r.failed++; continue; }
    try {
      await send({ to: d.email, ...mail }); await set("sent"); r.sent++; inARow = 0;
    } catch (e) {
      const why = String(e?.code || e?.message || "error").replaceAll(d.email, "[address]").slice(0, 120);
      if (e?.hold) { await db.prepare("UPDATE deliveries SET status = 'queued', tries = tries - 1, error = ? WHERE id = ?").bind(why, d.id).run(); r.held = why; break; }
      if (e?.permanent) {
        await set("failed", why); r.failed++;
        await db.prepare("UPDATE subscribers SET status = 'bounced' WHERE id = ?").bind(d.sid).run();
        await db.prepare("UPDATE deliveries SET status = 'cancelled' WHERE subscriber_id = ? AND status = 'queued'").bind(d.sid).run();
      } else if (e?.retry && d.tries + 1 < RETRIES) { await set("queued", why, now + 600 * 3 ** d.tries); r.retry++; inARow++; }
      else if (e?.retry) { await set("failed", why); r.failed++; inARow++; }
      else { await set("unsure", why); r.unsure++; inARow++; }
    }
  }
  return r;
}

// ---- writing to everybody: a draft first, then an explicit approval
export async function draft(db, { id, subject, text }, now) {
  if (!/^[a-z0-9-]{3,60}$/.test(id || "") || !subject || !text) return false;
  const w = await db.prepare("INSERT INTO campaigns (id, subject, text, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET subject = excluded.subject, text = excluded.text WHERE approved_at IS NULL RETURNING id").bind(id, subject, text, now).first();
  return !!w;                                                 // false when it was already approved: an approved text cannot change
}
export async function approve(db, id, now) {
  const ok = await db.prepare("UPDATE campaigns SET approved_at = ? WHERE id = ? AND approved_at IS NULL RETURNING id").bind(now, id).first();
  if (!ok) return null;
  const q = await db.prepare("INSERT OR IGNORE INTO deliveries (subscriber_id, message, due_at) SELECT id, ?, ? FROM subscribers WHERE status = 'active' RETURNING id").bind(`campaign:${id}`, now).all();
  return q.results.length;
}

export async function numbers(db) {
  const by = async (t) => Object.fromEntries((await db.prepare(`SELECT status, COUNT(*) AS n FROM ${t} GROUP BY status`).all()).results.map((x) => [x.status, x.n]));
  return { subscribers: await by("subscribers"), deliveries: await by("deliveries") };
}
// A leading = + - @ would run as a formula in a spreadsheet
const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
export async function exportCsv(db) {
  const { results } = await db.prepare("SELECT email, name, lang, source, status, asked_at, confirmed_at FROM subscribers ORDER BY asked_at").all();
  const iso = (t) => (t ? new Date(t * 1000).toISOString() : "");
  return ["email,name,lang,source,status,asked_at,confirmed_at", ...results.map((s) => [s.email, s.name, s.lang, s.source, s.status, iso(s.asked_at), iso(s.confirmed_at)].map(cell).join(","))].join("\n") + "\n";
}
