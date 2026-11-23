import { prisma } from "../../config/database.js";
import type { CreateTaskInput, SyncTasksInput, UpdateTaskInput } from "./tasks.schema.js";

// Toda consulta filtra por userId: e isso que garante o ownership.
export const tasksRepository = {
  list: (userId: string) => prisma.task.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),

  create: (userId: string, data: CreateTaskInput) => prisma.task.create({ data: { ...data, userId } }),

  // Idempotente: o unique (userId, clientId) faz o banco ignorar o que ja foi importado.
  importMany: async (userId: string, tasks: SyncTasksInput["tasks"]) => {
    const { count } = await prisma.task.createMany({
      data: tasks.map((task) => ({ ...task, userId })),
      skipDuplicates: true,
    });
    const imported = await prisma.task.findMany({
      where: { userId, clientId: { in: tasks.map((task) => task.clientId) } },
      orderBy: { createdAt: "asc" },
    });
    return { created: count, tasks: imported };
  },

  update: async (userId: string, id: string, data: UpdateTaskInput) => {
    const { count } = await prisma.task.updateMany({ where: { id, userId }, data });
    return count === 0 ? null : prisma.task.findFirst({ where: { id, userId } });
  },

  remove: async (userId: string, id: string) => {
    const { count } = await prisma.task.deleteMany({ where: { id, userId } });
    return count > 0;
  },
};
