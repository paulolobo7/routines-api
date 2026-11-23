import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../shared/middlewares/auth.middleware.js";
import { tasksController } from "./tasks.controller.js";

export async function tasksRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireAuth);

  app.get("/tasks", tasksController.list);
  app.post("/tasks", tasksController.create);
  app.post("/tasks/sync", { bodyLimit: 512 * 1024 }, tasksController.sync);
  app.put("/tasks/:id", tasksController.update);
  app.delete("/tasks/:id", tasksController.remove);
}
