import { z } from "zod";

export const createSessionSchema = z.strictObject({
  clientSessionId: z.uuid(),
  taskId: z.uuid().nullish(),
  completedAt: z.iso.datetime({ offset: true }).pipe(z.coerce.date()).optional(),
  type: z.enum(["focus", "shortBreak", "longBreak"]),
  durationMinutes: z.number().int().min(1).max(180),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
