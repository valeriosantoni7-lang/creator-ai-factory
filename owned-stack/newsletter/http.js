// The web side: form, confirmation, unsubscribe, admin.
import * as core from "./core.js";
import { esc, TEXTS } from "./render.js";
import { sender } from "./send.js";
const SAFE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const json = (status, data, more = {}) => Response.json(data, { status, headers: { ...SAFE, ...more } });
const secs = () => Math.floor(Date.now() / 1000);

function view(cfg, lang, title, button) {
  return new Response(`<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f9f5ee;color:#141414;font:18px/1.5 system-ui,sans-serif}main{max-width:30rem;padding:24px;text-align:center}button{font:inherit;font-weight:700;background:${esc(cfg.accent)};color:#fff;border:0;border-radius:999px;padding:14px 28px;cursor:pointer}</style></head>
<body><main><h1 style="font-size:1.5rem">${esc(title)}</h1>${button ? `<form method="post"><button>${esc(button)}</button></form>` : ""}</main></body></html>`,
  { status: 200, headers: { ...SAFE, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" } });
}

async function admin(request, env, cfg, path, now) {
  const digest = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const given = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const [a, b] = await Promise.all([digest(given), digest(env.ADMIN_KEY || "")]);
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 32 || a.reduce((d, x, i) => d | (x ^ b[i]), 0)) return json(401, { ok: false });
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
  if (request.method === "GET" && path === "/admin/numbers") return json(200, await core.numbers(env.DB));
  if (request.method === "GET" && path === "/admin/export") return new Response(await core.exportCsv(env.DB), { headers: { ...SAFE, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=subscribers.csv" } });
  if (request.method === "POST" && path === "/admin/draft") return (await core.draft(env.DB, body, now)) ? json(200, { ok: true }) : json(400, { ok: false });
  if (request.method === "POST" && path === "/admin/approve") { const n = await core.approve(env.DB, body.id, now); return n === null ? json(400, { ok: false }) : json(200, { ok: true, queued: n }); }
  if (request.method === "POST" && path === "/admin/erase") return json((await core.erase(env.DB, body.email)) ? 200 : 400, { ok: true });
  return json(404, { ok: false });
}

export async function handle(request, env, cfg) {
  const url = new URL(request.url), path = url.pathname, now = secs();
  if (core.checkConfig(cfg, env.SECRET).length) return json(500, { ok: false, error: "configuration" });
  if (path.startsWith("/admin/")) return admin(request, env, cfg, path, now);

  if (path === "/subscribe") {
    const from = request.headers.get("Origin") || "";
    if (!cfg.sites.includes(from)) return json(403, { ok: false });
    const cors = { "Access-Control-Allow-Origin": from, Vary: "Origin" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...SAFE, ...cors, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
    if (request.method !== "POST") return json(405, { ok: false }, cors);
    if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "none" })).success) return json(429, { ok: false, error: "slow down" }, cors);
    const raw = await request.text(); let input = null;
    if (raw.length <= 2000) try { input = JSON.parse(raw); } catch {}
    if (!input || typeof input !== "object") return json(400, { ok: false, error: "format" }, cors);
    const r = await core.subscribe(env.DB, cfg, input, now);
    return json(r.ok ? 200 : 400, r, cors);
  }

  if (path === "/confirm" || path === "/leave") {
    const action = path.slice(1), id = url.searchParams.get("s") || "";
    const person = await env.DB.prepare("SELECT lang FROM subscribers WHERE id = ?").bind(id).first();
    const lang = person?.lang || cfg.languages[0], T = TEXTS[lang];
    if (!(await core.verify(env.SECRET, action, id, url.searchParams.get("t"))) || !person) return view(cfg, lang, T.bad);
    // Opening the link only shows a button: email scanners open every link, and would confirm or remove people by themselves
    if (request.method === "GET") return action === "confirm" ? view(cfg, lang, T.askConfirm, T.yes) : view(cfg, lang, T.askLeave, T.stop);
    if (request.method !== "POST") return json(405, { ok: false });
    if (action === "confirm") { await core.confirm(env.DB, cfg, id, now); return view(cfg, lang, T.done); }
    await core.leave(env.DB, id, now); return view(cfg, lang, T.gone);   // also the one-click button of Gmail and Yahoo (RFC 8058)
  }
  return json(404, { ok: false });
}

export async function cron(env, cfg) {
  const bad = core.checkConfig(cfg, env.SECRET); if (bad.length) throw new Error("configuration: " + bad.join("; "));
  const now = secs(), r = await core.round(env.DB, cfg, env.SECRET, sender(env, cfg, now), now);
  if (r.held || r.sent + r.retry + r.failed + r.unsure) console.log(JSON.stringify(r));   // numbers only, never addresses
  return r;
}
