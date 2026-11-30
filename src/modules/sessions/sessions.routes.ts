import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../shared/middlewares/auth.middleware.js";
import { createSession } from "./sessions.controller.js";
import { getStats } from "./stats.service.js";

export async function sessionsRoutes(app: FastifyInstance) {
  app.get("/sessions/stats", { preHandler: requireAuth }, async (request) => ({
    data: await getStats(request.authSession!.user.id),
  }));
  app.post("/sessions", { preHandler: requireAuth }, createSession);
}
