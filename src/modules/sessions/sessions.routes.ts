import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../shared/middlewares/auth.middleware.js";
import { createSession } from "./sessions.controller.js";

export async function sessionsRoutes(app: FastifyInstance) {
  app.post("/sessions", { preHandler: requireAuth }, createSession);
}
