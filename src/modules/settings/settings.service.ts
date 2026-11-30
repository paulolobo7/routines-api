import type { z } from "zod";
import { AppError } from "../../shared/errors/AppError.js";
import { settingsRepository } from "./settings.repository.js";
import { timerDefaults, type settingsSchema } from "./settings.schema.js";

export const settingsService = {
  async get(userId: string) {
    return await settingsRepository.get(userId) ?? timerDefaults;
  },
  async save(userId: string, input: z.infer<typeof settingsSchema>) {
    if (input.timezone && !(await settingsRepository.supportsTimezone(input.timezone))) {
      throw new AppError(400, "INVALID_TIMEZONE", "Fuso horário desconhecido");
    }
    return settingsRepository.save(userId, input);
  },
};
