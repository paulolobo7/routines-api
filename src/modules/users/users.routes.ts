import type { FastifyInstance } from "fastify";

import { requireAuth } from "../../shared/middlewares/auth.middleware.js";

export async function usersRoutes(app: FastifyInstance) {
  // A sessão já traz o usuário (validada pelo requireAuth), então não precisa de nova consulta ao banco.
  app.get("/users/me", { preHandler: requireAuth }, async (request) => {
    const { id, name, email, image, createdAt } = request.authSession!.user;
    return { data: { id, name, email, image, createdAt } };
  });
}
