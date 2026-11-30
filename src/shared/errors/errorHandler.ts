import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";

import { AppError } from "./AppError.js";

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
) {
  return reply.status(statusCode).send({
    error: { code, message, details, requestId: request.id },
  });
}

export function errorHandler(
  error: FastifyError | AppError | ZodError,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof AppError) {
    return sendError(request, reply, error.statusCode, error.code, error.message, error.details);
  }

  if (error instanceof ZodError) {
    return sendError(request, reply, 400, "VALIDATION_ERROR", "Dados inválidos", error.issues);
  }

  const statusCode = "statusCode" in error ? error.statusCode : undefined;

  if (statusCode && statusCode >= 400 && statusCode < 500) {
    return sendError(request, reply, statusCode, error.code ?? "BAD_REQUEST", error.message);
  }

  request.log.error(error);
  return sendError(request, reply, 500, "INTERNAL_ERROR", "Erro interno do servidor");
}

export function notFoundHandler(request: FastifyRequest, reply: FastifyReply) {
  return sendError(request, reply, 404, "ROUTE_NOT_FOUND", "Rota não encontrada");
}
