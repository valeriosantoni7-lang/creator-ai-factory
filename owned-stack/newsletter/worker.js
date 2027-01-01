import cfg from "./config.js";
import { handle, cron } from "./http.js";
export default {
  fetch: (request, env) => handle(request, env, cfg),
  scheduled: (_, env, ctx) => ctx.waitUntil(cron(env, cfg)),
};
