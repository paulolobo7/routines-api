import type { FastifyReply, FastifyRequest } from "fastify";

import { createSessionSchema } from "./sessions.schema.js";
import { sessionsService } from "./sessions.service.js";

export async function createSession(request: FastifyRequest, reply: FastifyReply) {
  const input = createSessionSchema.parse(request.body);
  const data = await sessionsService.record(request.authSession!.user.id, input);
  return reply.status(201).send({ data });
}
