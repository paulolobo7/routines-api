import type { z } from "zod";
import { prisma } from "../../config/database.js";
import type { settingsSchema } from "./settings.schema.js";

const select = { focusDuration: true, shortBreakDuration: true, longBreakDuration: true, timezone: true };

export const settingsRepository = {
  get(userId: string) {
    return prisma.timerSettings.findUnique({ where: { userId }, select });
  },
  async supportsTimezone(zone: string) {
    const [result] = await prisma.$queryRaw<{ supported: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = ${zone}) AS supported
    `;
    return result.supported;
  },
  save(userId: string, data: z.infer<typeof settingsSchema>) {
    return prisma.timerSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data, select });
  },
};
