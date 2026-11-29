import { prisma } from "../../config/database.js";
import type { CreateSessionInput } from "./sessions.schema.js";

export async function recordSession(userId: string, input: CreateSessionInput) {
  return prisma.$transaction(async (tx) => {
    if (input.taskId) {
      // Mantém a tarefa disponível até o registro e o incremento terminarem.
      const [task] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM task WHERE id = ${input.taskId} AND "userId" = ${userId} FOR KEY SHARE
      `;
      if (!task) return { status: "missing-task" } as const;
    }

    const [session] = await tx.focusSession.createManyAndReturn({
      data: { userId, ...input },
      skipDuplicates: true,
    });
    if (!session) return { status: "duplicate" } as const;

    if (input.type === "focus" && input.taskId) {
      await tx.task.update({
        where: { id: input.taskId, userId },
        data: {
          pomodorosCompleted: { increment: 1 },
          timeSpentMinutes: { increment: input.durationMinutes },
        },
      });
    }
    return { status: "created", session } as const;
  });
}

export const sessionsRepository = { record: recordSession };
