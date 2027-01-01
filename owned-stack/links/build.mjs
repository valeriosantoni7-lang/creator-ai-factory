// Link-in-bio page from one JSON file: a single static HTML file with no scripts, no cookies and no third parties.
//   node build.mjs links.example.json out
// Writes out/index.html and, for the optional click counter, out/targets.json.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// WCAG contrast of white text on the accent colour
export function contrastWithWhite(hex) {
  const l = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] + 0.05);
}

export function check(c) {
  const bad = [], ids = new Set();
  if (!c.name) bad.push("name is missing");
  if (!/^#[0-9a-f]{6}$/i.test(c.accent || "")) bad.push("accent must look like #C81E28");
  else if (contrastWithWhite(c.accent) < 4.5) bad.push(`accent ${c.accent} is too light for white text (contrast ${contrastWithWhite(c.accent).toFixed(1)}, needs 4.5)`);
  if (c.counter && !/^https:\/\/[^/]+$/.test(c.counter)) bad.push("counter must be an https origin without a path");
  for (const l of (c.sections || []).flatMap((s) => s.links || [])) {
    if (!/^[a-z0-9-]{1,40}$/.test(l.id || "")) bad.push(`bad id "${l.id}": lowercase letters, digits and dashes only`);
    if (ids.has(l.id)) bad.push(`id "${l.id}" is used twice`);
    ids.add(l.id);
    if (!l.label) bad.push(`link "${l.id}" has no label`);
    if (!/^(https:\/\/|mailto:)\S+$/.test(l.url || "")) bad.push(`link "${l.id}" must start with https:// or mailto:`);
    for (const k of ["from", "until"]) if (l[k] && Number.isNaN(Date.parse(l[k]))) bad.push(`link "${l.id}": ${k} is not a date`);
  }
  if (!ids.size) bad.push("no links");
  return bad;
}

// A link with "from" and "until" is on the page on those days, both included
export const visible = (l, today) => (!l.from || today >= l.from) && (!l.until || today <= l.until);

export function page(c, today) {
  const href = (l) => esc(c.counter && l.url.startsWith("https://") ? `${c.counter}/${l.id}` : l.url);
  const item = (l) => `<a class="l${l.featured ? " f" : ""}" href="${href(l)}"><b>${esc(l.label)}</b>${l.note ? `<small>${esc(l.note)}</small>` : ""}</a>`;
  const body = (c.sections || []).map((s) => ({ ...s, links: (s.links || []).filter((l) => visible(l, today)) })).filter((s) => s.links.length)
    .map((s) => `<section>${s.title ? `<h2>${esc(s.title)}</h2>` : ""}${s.links.map(item).join("")}</section>`).join("\n");
  return `<!DOCTYPE html>
<html lang="${esc(c.lang || "en")}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow">
<title>${esc(c.name)}</title><meta name="description" content="${esc(c.bio)}">${c.url ? `<link rel="canonical" href="${esc(c.url)}">` : ""}
<style>
:root{--a:${c.accent};--bg:#f9f5ee;--card:#fff;--t:#141414;--t2:#4b443d}
@media(prefers-color-scheme:dark){:root{--bg:#121110;--card:#1f1c1a;--t:#f6f1ea;--t2:#cdc3b6}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:17px/1.45 system-ui,sans-serif}
header{background:var(--a);color:#fff;text-align:center;padding:44px 20px 30px}header img{width:104px;height:104px;border-radius:50%;object-fit:cover}
h1{font:700 2rem/1.1 Georgia,serif;margin:14px 0 8px}header p{margin:0 auto;max-width:34ch}
main{max-width:520px;margin:0 auto;padding:22px 20px 40px}h2{font-size:1rem;margin:26px 0 10px}
.l{display:block;background:var(--card);color:inherit;text-decoration:none;border:1px solid rgba(120,100,80,.25);border-radius:14px;padding:14px 18px;margin-bottom:10px;min-height:56px}
.l b,.l small{display:block}.l small{color:var(--t2);font-size:.88rem;margin-top:2px}.l.f{background:var(--a);color:#fff;border-color:var(--a)}.l.f small{color:#fff}
.l:focus-visible{outline:3px solid var(--t);outline-offset:3px}footer{color:var(--t2);font-size:.85rem;margin-top:28px}
</style></head><body>
<header>${c.avatar ? `<img src="${esc(c.avatar)}" alt="">` : ""}<h1>${esc(c.name)}</h1><p>${esc(c.bio)}</p></header>
<main>
${body}
${c.footer ? `<footer>${esc(c.footer)}</footer>` : ""}
</main></body></html>
`;
}

// Only these addresses can be reached through the counter: it is never an open redirect
export const targets = (c) => Object.fromEntries((c.sections || []).flatMap((s) => s.links || []).filter((l) => l.url.startsWith("https://")).map((l) => [l.id, l.url]));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [src, out = "out", today = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
  if (!src) { console.error("usage: node build.mjs <links.json> [out folder] [YYYY-MM-DD]"); process.exit(1); }
  const c = JSON.parse(fs.readFileSync(src, "utf8")), bad = check(c);
  if (bad.length) { console.error("Not built:\n- " + bad.join("\n- ")); process.exit(1); }
  fs.mkdirSync(out, { recursive: true });
  if (c.avatar) fs.copyFileSync(path.resolve(path.dirname(src), c.avatar), path.join(out, path.basename(c.avatar)));
  fs.writeFileSync(path.join(out, "index.html"), page({ ...c, avatar: c.avatar && path.basename(c.avatar) }, today));
  fs.writeFileSync(path.join(out, "targets.json"), JSON.stringify(targets(c), null, 2) + "\n");
  console.log(`Built ${path.join(out, "index.html")} for ${today}`);
}
