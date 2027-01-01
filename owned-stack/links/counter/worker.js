// Optional click counter for the link page (Cloudflare Worker + D1).
// GET /<id>   → adds one to today's count for that link and redirects. Stores a day, an id and a number: no IP, no cookie, no user agent.
// GET /stats  → counts per link for the last 28 days, with the header "Authorization: Bearer <STATS_KEY>".
import TARGETS from "./targets.json";
import { handle } from "./logic.js";
export default { fetch: (request, env, ctx) => handle(request, env, ctx, TARGETS) };
