import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  RESEND_API_KEY: z.string().min(1).optional(),
  GMAIL_CLIENT_ID: z.string().min(1).optional(),
  GMAIL_CLIENT_SECRET: z.string().min(1).optional(),
  GMAIL_REFRESH_TOKEN: z.string().min(1).optional(),
  RESET_EMAIL_FROM: z.email().optional(),
  PORT: z.coerce.number().int().min(1).max(65_535),
  CLIENT_ORIGIN: z.url(),
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
});

const parsedEnv = envSchema.safeParse({
  ...process.env,
  GMAIL_CLIENT_ID: process.env.GMAIL_CLIENT_ID || undefined,
  GMAIL_CLIENT_SECRET: process.env.GMAIL_CLIENT_SECRET || undefined,
  GMAIL_REFRESH_TOKEN: process.env.GMAIL_REFRESH_TOKEN || undefined,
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

const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, RESET_EMAIL_FROM } = env;
if ((GMAIL_CLIENT_ID || GMAIL_CLIENT_SECRET || GMAIL_REFRESH_TOKEN) &&
    !(GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REFRESH_TOKEN && RESET_EMAIL_FROM)) {
  throw new Error("Configure GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN e RESET_EMAIL_FROM para usar o Gmail.");
}

export const gmailOAuth = GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REFRESH_TOKEN
  ? { clientId: GMAIL_CLIENT_ID, clientSecret: GMAIL_CLIENT_SECRET, refreshToken: GMAIL_REFRESH_TOKEN }
  : undefined;
