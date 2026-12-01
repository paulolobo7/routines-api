import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  RESEND_API_KEY: z.string().min(1).optional(),
  RESET_EMAIL_FROM: z.email().optional(),
  PORT: z.coerce.number().int().min(1).max(65_535),
  CLIENT_ORIGIN: z.url(),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
});

const parsedEnv = envSchema.safeParse({
  ...process.env,
  RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
  RESET_EMAIL_FROM: process.env.RESET_EMAIL_FROM || undefined,
});

if (!parsedEnv.success) {
  const invalidVariables = parsedEnv.error.issues
    .map((issue) => `${issue.path.join(".")} (${issue.message})`)
    .join(", ");

  throw new Error(`Variáveis de ambiente inválidas: ${invalidVariables}`);
}

export const env = parsedEnv.data;
