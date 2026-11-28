import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import type { FastifyInstance, FastifySchema } from "fastify";
import { z } from "zod";

import { createSessionSchema } from "../modules/sessions/sessions.schema.js";
import { settingsSchema } from "../modules/settings/settings.schema.js";
import { createTaskSchema, syncTasksSchema, taskParamsSchema, updateTaskSchema } from "../modules/tasks/tasks.schema.js";

function input(schema: z.ZodType) {
  return z.toJSONSchema(schema, {
    target: "openapi-3.0", io: "input", unrepresentable: "any",
    override({ zodSchema, jsonSchema }) {
      if (zodSchema instanceof z.ZodDate) Object.assign(jsonSchema, { type: "string", format: "date-time" });
    },
  });
}

const timestamp = z.iso.datetime();
const auditFields = { id: z.string(), userId: z.string(), createdAt: timestamp, updatedAt: timestamp };
const task = z.object({
  ...auditFields, title: z.string(), pomodorosNeeded: z.int(), pomodorosCompleted: z.int(),
  timeSpentMinutes: z.int(), completed: z.boolean(), clientId: z.string().nullable(),
});
const session = createSessionSchema.extend({ ...auditFields, taskId: z.string().nullable(), completedAt: timestamp });
const settings = settingsSchema.required();
const profile = z.object({
  id: z.string(), name: z.string().nullable(), email: z.email(), image: z.string().nullable(), createdAt: timestamp,
});
const stats = z.object({
  focusTimeToday: z.string(), sessionsToday: z.int(), focusSessionsToday: z.int(), streak: z.int(),
  averagePerDay: z.string(), last7Days: z.array(z.object({ day: z.string(), minutes: z.int() })).length(7),
});
const error = input(z.object({ error: z.object({
  code: z.string(), message: z.string(), requestId: z.string(), details: z.unknown().optional(),
}) }));
const data = (schema: z.ZodType) => input(z.object({ data: schema }));

const protectedRoute = { security: [{ sessionCookie: [] }] };
const taskId = input(taskParamsSchema);
const noContent = { type: "null", description: "Tarefa excluída" };
const contracts: Record<string, FastifySchema & { response: Record<number, object> }> = {
  "GET /health": { summary: "Consultar o estado da API", response: { 200: data(z.object({ status: z.literal("ok") })) } },
  "GET /users/me": { ...protectedRoute, summary: "Consultar o perfil da sessão", response: { 200: data(profile) } },
  "GET /tasks": { ...protectedRoute, summary: "Listar tarefas do usuário", response: { 200: data(z.array(task)) } },
  "POST /tasks": {
    ...protectedRoute, summary: "Criar tarefa", body: input(createTaskSchema),
    response: { 201: data(task), 400: error },
  },
  "POST /tasks/sync": {
    ...protectedRoute, summary: "Importar tarefas locais", body: input(syncTasksSchema),
    response: { 200: data(z.object({ created: z.int(), skipped: z.int(), tasks: z.array(task) })), 400: error },
    description: "A chave clientId é única por usuário. O campo data inclui created, skipped e tasks. O número de ciclos concluídos deve ser menor ou igual ao previsto.",
  },
  "PUT /tasks/:id": {
    ...protectedRoute, summary: "Atualizar tarefa", params: taskId,
    body: { ...input(updateTaskSchema), minProperties: 1 }, response: { 200: data(task), 400: error, 404: error },
  },
  "DELETE /tasks/:id": {
    ...protectedRoute, summary: "Excluir tarefa", params: taskId, response: { 204: noContent, 404: error },
  },
  "POST /sessions": {
    ...protectedRoute, summary: "Registrar ciclo do temporizador", body: input(createSessionSchema),
    response: { 201: data(session), 400: error, 404: error, 409: error },
  },
  "GET /sessions/stats": {
    ...protectedRoute, summary: "Consultar estatísticas de foco",
    response: { 200: data(stats) },
    description: "Agrupa os ciclos por dia no fuso salvo nas configurações do usuário.",
  },
  "GET /settings": { ...protectedRoute, summary: "Consultar configurações do temporizador", response: { 200: data(settings) } },
  "PUT /settings": { ...protectedRoute, summary: "Salvar configurações do temporizador", body: input(settingsSchema), response: { 200: data(settings), 400: error } },
};

export async function registerDocs(app: FastifyInstance) {
  await app.register(swagger, {
    openapi: {
      openapi: "3.0.3",
      info: {
        title: "Routines API", version: "1.0.0",
        description: "Rotas de domínio do Routines. Para autenticação, use o Better Auth em /api/auth/sign-up/email, /api/auth/sign-in/email, /api/auth/get-session e /api/auth/sign-out. As rotas privadas usam o cookie da sessão.",
      },
      components: { securitySchemes: { sessionCookie: { type: "apiKey", in: "cookie", name: "better-auth.session_token" } } },
    },
    // A transformação descreve a rota sem interferir na validação Zod do controlador.
    transform({ route, url }) {
      const schema = contracts[`${route.method} ${url}`];
      if (!schema) return { url, schema: { hide: true } };
      const response = { ...(schema.security ? { 401: error } : {}), ...schema.response };
      return { url, schema: { ...schema, response } };
    },
  });
  await app.register(swaggerUi, { routePrefix: "/docs", staticCSP: true });
}
