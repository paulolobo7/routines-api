import { z } from "zod";

const duration = z.number().int().min(1).max(180);
export const timerDefaults = {
  focusDuration: 25, shortBreakDuration: 5, longBreakDuration: 15, timezone: "UTC",
};

export const settingsSchema = z.strictObject({
  focusDuration: duration,
  shortBreakDuration: duration,
  longBreakDuration: duration,
  timezone: z.string().min(1).max(100).optional(),
});
