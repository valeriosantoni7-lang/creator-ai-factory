// How an email leaves. Change provider here and nowhere else.
const permanent = new Set(["E_RECIPIENT_SUPPRESSED"]);                          // this address is dead
// Refused because of us (plan, limits, settings), not because of the person: nothing was sent, everything stays in the queue
const hold = new Set(["E_RATE_LIMIT_EXCEEDED", "E_DAILY_LIMIT_EXCEEDED", "E_RECIPIENT_PLAN_RESTRICTED", "E_RECIPIENT_NOT_ALLOWED", "E_ACCOUNT_SUSPENDED", "E_SENDER_NOT_VERIFIED", "E_SENDER_DOMAIN_NOT_AVAILABLE"]);

export function sender(env, cfg, now) {
  // The default. Nothing leaves: emails are written to the "outbox" table.
  if (env.MODE !== "live") return (m) => env.DB.prepare("INSERT INTO outbox (at, recipient, subject, text, html, headers) VALUES (?, ?, ?, ?, ?, ?)").bind(now, m.to, m.subject, m.text, m.html, JSON.stringify(m.headers)).run();
  // Cloudflare Email Service. It is meant for service emails (confirmations, receipts): read its rules before you send a newsletter with it.
  if (env.EMAIL) return async (m) => {
    try { await env.EMAIL.send({ from: cfg.sender, to: m.to, replyTo: cfg.replyTo, subject: m.subject, text: m.text, html: m.html, headers: m.headers }); }
    catch (e) { throw Object.assign(new Error(e.code || "send failed"), { code: e.code, permanent: permanent.has(e.code), hold: hold.has(e.code) }); }
  };
  // Any other provider with an HTTP API: adapt the body to its documentation. Key: npx wrangler secret put PROVIDER_KEY
  if (env.PROVIDER_URL) return async (m) => {
    const r = await fetch(env.PROVIDER_URL, { method: "POST", headers: { Authorization: `Bearer ${env.PROVIDER_KEY}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ from: `${cfg.sender.name} <${cfg.sender.email}>`, to: [m.to], reply_to: cfg.replyTo, subject: m.subject, text: m.text, html: m.html, headers: m.headers }) });
    if (!r.ok) throw Object.assign(new Error(`provider ${r.status}`), { hold: [401, 402, 403, 429].includes(r.status) });
  };
  throw new Error("MODE is live but there is no provider");
}
