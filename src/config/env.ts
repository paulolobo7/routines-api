import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: z.coerce.number().int().min(1).max(65_535),
  CLIENT_ORIGIN: z.url(),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  const invalidVariables = parsedEnv.error.issues
    .map((issue) => `${issue.path.join(".")} (${issue.message})`)
    .join(", ");

  throw new Error(`Variáveis de ambiente inválidas: ${invalidVariables}`);
}

export const env = parsedEnv.data;
