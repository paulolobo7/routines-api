import { prisma } from "../../config/database.js";
import type { CreateSessionInput } from "./sessions.schema.js";

export async function recordSession(userId: string, input: CreateSessionInput) {
  return prisma.$transaction(async (tx) => {
    let incrementPomodoros = false;
    if (input.taskId) {
      // Serializa ciclos da mesma tarefa para avaliar o limite com os contadores atuais.
      const [task] = await tx.$queryRaw<{ increment: boolean }[]>`
        SELECT "pomodorosCompleted" < "pomodorosNeeded" AS increment
        FROM task WHERE id = ${input.taskId} AND "userId" = ${userId} FOR UPDATE
      `;
      if (!task) return { status: "missing-task" } as const;
      incrementPomodoros = task.increment;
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
          pomodorosCompleted: { increment: incrementPomodoros ? 1 : 0 },
          timeSpentMinutes: { increment: input.durationMinutes },
        },
      });
    }
    return { status: "created", session } as const;
  });
}

export const sessionsRepository = { record: recordSession };
