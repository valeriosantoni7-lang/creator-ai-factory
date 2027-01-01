// One source for the HTML and the plain text version: **bold**, [label](https://…), lines starting with "- ", {{name|fallback}}.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fill = (t, name) => t.replace(/\{\{name\|([^}]*)\}\}/g, (_, alt) => name || alt);
const LINK = /\[([^\]]+)\]\(((?:https:\/\/|http:\/\/localhost:\d+\/)[^\s)]+)\)/g;   // https only; localhost is for local.mjs

export const TEXTS = {
  en: { confirmSubject: "One click to confirm", confirm: "Hi {{name|there}},\n\nyou asked for emails from {{who}}. Press the link to confirm:\n\n[Yes, sign me up]({{url}})\n\nIf it wasn't you, ignore this email: nothing else will arrive.",
    why: "You get this because you signed up and confirmed.", leave: "Unsubscribe", privacy: "Privacy",
    askConfirm: "Confirm your subscription?", yes: "Yes, sign me up", done: "You're in. The first email is on its way.", askLeave: "Stop all emails?", stop: "Yes, unsubscribe me", gone: "Done: no more emails.", bad: "This link is not valid." },
  it: { confirmSubject: "Un tocco per confermare", confirm: "Ciao {{name|a te}},\n\nhai chiesto le email di {{who}}. Premi il link per confermare:\n\n[Sì, iscrivimi]({{url}})\n\nSe non sei stato tu, ignora questa email: non arriverà altro.",
    why: "Ricevi questa email perché ti sei iscritto e hai confermato.", leave: "Disiscriviti", privacy: "Privacy",
    askConfirm: "Confermi l'iscrizione?", yes: "Sì, iscrivimi", done: "Fatto. La prima email è in arrivo.", askLeave: "Vuoi fermare tutte le email?", stop: "Sì, disiscrivimi", gone: "Fatto: non arriverà più niente.", bad: "Questo link non è valido." },
};

export function render(source, { name = "", accent = "#333333", footer = [], lang = "en", title = "" } = {}) {
  const t = fill(source, name).trim();
  const text = [t.replace(LINK, "$1: $2").replace(/\*\*(.+?)\*\*/g, "$1"), ...(footer.length ? ["--\n" + footer.map((f) => (f.url ? `${f.label}: ${f.url}` : f.label)).join("\n")] : [])].join("\n\n");
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(LINK, (_, l, u) => `<a href="${u}" style="color:${accent};font-weight:bold">${l}</a>`);
  const blocks = t.split(/\n{2,}/).map((b) => {
    const lines = b.split("\n");
    return lines.every((l) => l.startsWith("- ")) ? `<ul style="margin:0 0 16px;padding-left:22px">${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>` : `<p style="margin:0 0 16px">${lines.map(inline).join("<br>")}</p>`;
  }).join("\n");
  const foot = footer.map((f) => (f.url ? `<a href="${esc(f.url)}" style="color:#5f574f">${esc(f.label)}</a>` : esc(f.label))).join("<br>");
  const html = `<!DOCTYPE html><html lang="${esc(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head><body style="margin:0;background:#ffffff">
<div style="max-width:560px;margin:0 auto;padding:24px 20px;font:16px/1.55 Arial,sans-serif;color:#141414">
${blocks}
${foot ? `<p style="margin:28px 0 0;padding-top:14px;border-top:1px solid #ddd6cb;font-size:13px;color:#5f574f">${foot}</p>` : ""}
</div></body></html>`;
  return { text, html };
}
