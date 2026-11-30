import { AppError } from "../../shared/errors/AppError.js";
import { sessionsRepository } from "./sessions.repository.js";
import type { CreateSessionInput } from "./sessions.schema.js";

export const sessionsService = {
  async record(userId: string, input: CreateSessionInput) {
    const result = await sessionsRepository.record(userId, input);
    if (result.status === "missing-task") {
      throw new AppError(404, "TASK_NOT_FOUND", "Tarefa não encontrada");
    }
    if (result.status === "duplicate") {
      throw new AppError(409, "SESSION_ALREADY_RECORDED", "Ciclo já registrado");
    }
    return result.session;
  },
};
