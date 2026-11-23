import { AppError } from "../../shared/errors/AppError.js";
import { tasksRepository } from "./tasks.repository.js";
import type { CreateTaskInput, SyncTasksInput, UpdateTaskInput } from "./tasks.schema.js";

const notFound = () => new AppError(404, "TASK_NOT_FOUND", "Tarefa não encontrada");

export const tasksService = {
  list: (userId: string) => tasksRepository.list(userId),

  create: (userId: string, input: CreateTaskInput) => tasksRepository.create(userId, input),

  async sync(userId: string, input: SyncTasksInput) {
    if (input.tasks.length === 0) return { created: 0, skipped: 0, tasks: [] };
    const { created, tasks } = await tasksRepository.importMany(userId, input.tasks);
    // skipped = enviadas que ja existiam (ou repetidas no mesmo envio)
    return { created, skipped: input.tasks.length - created, tasks };
  },

  async update(userId: string, id: string, input: UpdateTaskInput) {
    // Tarefa de outro usuario e tarefa inexistente dao o mesmo 404 (nao revela que o id existe).
    const task = await tasksRepository.update(userId, id, input);
    if (!task) throw notFound();
    return task;
  },

  async remove(userId: string, id: string) {
    if (!(await tasksRepository.remove(userId, id))) throw notFound();
  },
};
