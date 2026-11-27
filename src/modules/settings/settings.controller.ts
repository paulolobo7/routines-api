import type { FastifyRequest } from "fastify";
import { settingsSchema } from "./settings.schema.js";
import { settingsService } from "./settings.service.js";

export const settingsController = {
  async get(request: FastifyRequest) {
    return { data: await settingsService.get(request.authSession!.user.id) };
  },
  async save(request: FastifyRequest) {
    return { data: await settingsService.save(request.authSession!.user.id, settingsSchema.parse(request.body)) };
  },
};
