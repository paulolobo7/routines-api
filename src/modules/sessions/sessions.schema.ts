import { z } from "zod";

export const createSessionSchema = z.strictObject({
  clientSessionId: z.uuid(),
  taskId: z.uuid().nullish(),
  type: z.enum(["focus", "shortBreak", "longBreak"]),
  durationMinutes: z.number().int().min(1).max(180),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
