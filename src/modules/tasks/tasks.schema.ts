import { z } from "zod";

// Limites espelham o front (task-list.tsx): 1 a 12 pomodoros, titulo com trim e nao vazio.
const title = z.string().trim().min(1).max(200);
const pomodorosNeeded = z.number().int().min(1).max(12);

export const createTaskSchema = z.object({ title, pomodorosNeeded: pomodorosNeeded.default(1) }).strict();

// userId nunca vem do corpo: sempre da sessao.
export const updateTaskSchema = z
  .object({
    title,
    pomodorosNeeded,
    pomodorosCompleted: z.number().int().min(0),
    timeSpentMinutes: z.number().int().min(0),
    completed: z.boolean(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: "Informe ao menos um campo" });

// Importacao unica das tarefas do localStorage. clientId e o id que o front gerou.
export const syncTasksSchema = z
  .object({
    tasks: z
      .array(
        z
          .object({
            clientId: z.string().trim().min(1).max(64),
            title,
            pomodorosNeeded,
            pomodorosCompleted: z.number().int().min(0).max(12).default(0),
            timeSpentMinutes: z.number().int().min(0).default(0),
            completed: z.boolean().default(false),
            createdAt: z.coerce.date().optional(),
          })
          .strict()
          .refine((t) => t.pomodorosCompleted <= t.pomodorosNeeded, {
            message: "pomodorosCompleted não pode passar de pomodorosNeeded",
            path: ["pomodorosCompleted"],
          }),
      )
      .max(500),
  })
  .strict();

export const taskParamsSchema = z.object({ id: z.string().min(1) });

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type SyncTasksInput = z.infer<typeof syncTasksSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
