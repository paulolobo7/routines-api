import type { FastifyReply, FastifyRequest } from "fastify";

import { createTaskSchema, syncTasksSchema, taskParamsSchema, updateTaskSchema } from "./tasks.schema.js";
import { tasksService } from "./tasks.service.js";

// requireAuth garante authSession; o userId vem sempre dela.
const userIdOf = (request: FastifyRequest) => request.authSession!.user.id;

export const tasksController = {
  async list(request: FastifyRequest) {
    return { data: await tasksService.list(userIdOf(request)) };
  },

  async create(request: FastifyRequest, reply: FastifyReply) {
    const input = createTaskSchema.parse(request.body);
    const task = await tasksService.create(userIdOf(request), input);
    return reply.status(201).send({ data: task });
  },

  async sync(request: FastifyRequest) {
    const input = syncTasksSchema.parse(request.body);
    return { data: await tasksService.sync(userIdOf(request), input) };
  },

  async update(request: FastifyRequest) {
    const { id } = taskParamsSchema.parse(request.params);
    const input = updateTaskSchema.parse(request.body);
    return { data: await tasksService.update(userIdOf(request), id, input) };
  },

  async remove(request: FastifyRequest, reply: FastifyReply) {
    const { id } = taskParamsSchema.parse(request.params);
    await tasksService.remove(userIdOf(request), id);
    return reply.status(204).send();
  },
};
