const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget/i;
const SAFE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const plain = (text, status) => new Response(text, { status, headers: { ...SAFE, "Content-Type": "text/plain; charset=utf-8" } });

async function sameKey(given, expected) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([h(given), h(expected)]);
  return a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;
}

export async function handle(request, env, ctx, targets, now = new Date()) {
  if (request.method !== "GET" && request.method !== "HEAD") return plain("Method not allowed", 405);
  const id = new URL(request.url).pathname.slice(1);
  if (id === "stats") {
    const key = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
    if (!env.STATS_KEY || !(await sameKey(key, env.STATS_KEY))) return plain("Not allowed", 401);
    const since = new Date(now - 27 * 864e5).toISOString().slice(0, 10);
    const { results } = await env.DB.prepare("SELECT link, SUM(clicks) AS clicks FROM clicks WHERE day >= ? GROUP BY link ORDER BY clicks DESC").bind(since).all();
    return Response.json({ since, links: results }, { headers: SAFE });
  }
  if (!Object.hasOwn(targets, id)) return plain("Not found", 404);
  // Link previews and prefetches are not people
  const person = request.method === "GET" && !BOT.test(request.headers.get("User-Agent") || "") && !/prefetch/i.test((request.headers.get("Sec-Purpose") || "") + (request.headers.get("Purpose") || ""));
  if (person) {
    // Counting never delays or breaks the redirect
    ctx.waitUntil(env.DB.prepare("INSERT INTO clicks (day, link, clicks) VALUES (?, ?, 1) ON CONFLICT (day, link) DO UPDATE SET clicks = clicks + 1")
      .bind(now.toISOString().slice(0, 10), id).run().catch((e) => console.error("click not counted", e.message)));
  }
  return new Response(null, { status: 302, headers: { ...SAFE, Location: targets[id] } });
}
