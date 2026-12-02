import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";

import { prisma } from "../../config/database.js";
import { env, gmailOAuth } from "../../config/env.js";
import { sendGmailMessage } from "./gmail.js";

async function deliverResetEmail(email: string, token: string) {
  const link = new URL("/redefinir-senha", env.CLIENT_ORIGIN);
  link.hash = new URLSearchParams({ token }).toString();
  const message = {
    from: env.RESET_EMAIL_FROM!,
    to: email,
    subject: "Redefina sua senha do Routines",
    text: `Para escolher uma nova senha, abra o link em até 30 minutos:\n\n${link.href}\n\nSe você não pediu a troca, ignore este e-mail.`,
  };

  if (gmailOAuth) return sendGmailMessage(gmailOAuth, message);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...message, to: [email] }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Resend HTTP ${response.status}`);
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.CLIENT_ORIGIN],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: (gmailOAuth || env.RESEND_API_KEY) && env.RESET_EMAIL_FROM
      ? async ({ user, token }) => {
          // A resposta pública independe do tempo de entrega e da existência da conta.
          void deliverResetEmail(user.email, token).catch((error: unknown) => {
            console.error("Falha ao enviar o e-mail de redefinição de senha.",
              error instanceof Error ? error.name : "Erro desconhecido");
          });
        }
      : undefined,
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === "production",
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "strict",
    },
  },
});
