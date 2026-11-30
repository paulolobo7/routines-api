import type { FastifyInstance } from "fastify";
import { requireAuth } from "../../shared/middlewares/auth.middleware.js";
import { settingsController } from "./settings.controller.js";

export async function settingsRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireAuth);
  app.get("/settings", settingsController.get);
  app.put("/settings", settingsController.save);
}
