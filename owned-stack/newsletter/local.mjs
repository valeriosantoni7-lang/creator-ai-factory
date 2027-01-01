// Try everything on your computer: node local.mjs → http://localhost:8790
// A sign-up page, the real pages and the outbox. Nothing is sent. "Next day" moves the clock so you can read the whole sequence.
import http from "node:http";
import fs from "node:fs";
import * as core from "./core.js";
import { handle } from "./http.js";
import { sender } from "./send.js";
import { open } from "./sqlite.js";
const cfg0 = (await import(fs.existsSync(new URL("./config.js", import.meta.url)) ? "./config.js" : "./config.example.js")).default;
const PORT = Number(process.env.PORT || 8790), base = `http://localhost:${PORT}`, cfg = { ...cfg0, base, sites: [base] };
const env = { DB: open(), SECRET: "local-only-secret-local-only-secret", MODE: "outbox" }; let ahead = 0;
const round = () => { const now = Math.floor(Date.now() / 1000) + ahead; return core.round(env.DB, cfg, env.SECRET, sender(env, cfg, now), now); };
const home = () => `<!DOCTYPE html><meta charset="utf-8"><title>Local newsletter</title><style>body{font:16px/1.5 system-ui;max-width:640px;margin:30px auto;padding:0 20px}input,select,button{font:inherit;padding:8px}iframe{width:100%;height:330px;border:1px solid #ccc}</style>
<h1>Sign up</h1><form id="f"><input name="email" type="email" placeholder="email" required> <input name="name" placeholder="name"> <select name="lang">${cfg.languages.map((l) => `<option>${l}</option>`).join("")}</select> <button>Go</button></form><p id="m"></p>
<form method="post" action="/local/next"><button>Next day (+${ahead / 86400})</button></form><h2>Outbox</h2>
${env.DB.raw.prepare("SELECT * FROM outbox ORDER BY id DESC").all().map((m) => `<p><b>${m.subject.replace(/</g, "&lt;")}</b> → ${m.recipient}</p><iframe sandbox="allow-popups allow-popups-to-escape-sandbox" srcdoc="${m.html.replace("<head>", '<head><base target="_blank">').replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"></iframe>`).join("") || "<p>Empty</p>"}
<script>f.onsubmit=async e=>{e.preventDefault();const r=await fetch("/subscribe",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(f)))});m.textContent=JSON.stringify(await r.json());setTimeout(()=>location.reload(),600)}</script>`;
http.createServer(async (q, a) => {
  const chunks = []; for await (const c of q) chunks.push(c);
  if (q.url === "/local/next" && q.method === "POST") { ahead += 86400; await round(); a.writeHead(303, { Location: "/" }); return a.end(); }
  if (q.url === "/") { await round(); a.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return a.end(home()); }
  const r = await handle(new Request(base + q.url, { method: q.method, headers: q.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env, cfg);
  a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, "127.0.0.1", () => console.log(`Open ${base}`));
