import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { fromNodeHeaders } from "better-auth/node";
import Fastify from "fastify";

import { corsOptions } from "./config/cors.js";
import { env } from "./config/env.js";
import { registerDocs } from "./config/openapi.js";
import { settingsRoutes } from "./modules/settings/settings.routes.js";
import { sessionsRoutes } from "./modules/sessions/sessions.routes.js";
import { tasksRoutes } from "./modules/tasks/tasks.routes.js";
import { usersRoutes } from "./modules/users/users.routes.js";
import { errorHandler, notFoundHandler } from "./shared/errors/errorHandler.js";
import { auth } from "./shared/utils/auth.js";

export async function createApp() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === "production" ? "info" : "debug",
    },
  });

  await app.register(helmet);
  await app.register(cors, corsOptions);
  await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
  });

  app.addHook("onRequest", (request, reply, done) => {
    reply.header("x-request-id", request.id);
    done();
  });

  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);

  if (env.NODE_ENV !== "production") await registerDocs(app);

  app.get("/health", async () => ({
    data: { status: "ok" },
  }));

  await app.register(usersRoutes);
  await app.register(tasksRoutes);
  await app.register(sessionsRoutes);
  await app.register(settingsRoutes);

  // Ponte Fastify -> Better Auth: o Better Auth fala a API fetch (Request/Response),
  // então convertemos a requisição, delegamos ao auth.handler e copiamos a resposta.
  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    config: {
      rateLimit: { max: 10, timeWindow: "1 minute" },
    },
    async handler(request, reply) {
      const url = new URL(request.url, env.BETTER_AUTH_URL);
      const webRequest = new Request(url, {
        method: request.method,
        headers: fromNodeHeaders(request.headers),
        body: request.body ? JSON.stringify(request.body) : undefined,
      });

      const response = await auth.handler(webRequest);

      reply.status(response.status);
      response.headers.forEach((value, key) => {
        reply.header(key, value);
      });

      return reply.send(response.body ? await response.text() : null);
    },
  });

  return app;
}
