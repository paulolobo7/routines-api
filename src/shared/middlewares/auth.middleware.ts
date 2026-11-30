import { fromNodeHeaders } from "better-auth/node";
import type { FastifyRequest } from "fastify";

import { AppError } from "../errors/AppError.js";
import { auth } from "../utils/auth.js";

type AuthSession = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;

declare module "fastify" {
  interface FastifyRequest {
    authSession?: AuthSession;
  }
}

// preHandler para rotas de domínio: valida o cookie de sessão via Better Auth
// e anexa a sessão em request.authSession. Sem sessão válida -> 401.
export async function requireAuth(request: FastifyRequest) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(request.headers),
  });

  if (!session) {
    throw new AppError(401, "UNAUTHORIZED", "Autenticação necessária");
  }

  request.authSession = session;
}
