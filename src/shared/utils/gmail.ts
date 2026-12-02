import { z } from "zod";

const accessTokenSchema = z.object({ access_token: z.string().min(1) });

interface GmailOAuth {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

interface Message {
  from: string;
  to: string;
  subject: string;
  text: string;
}

export async function sendGmailMessage(oauth: GmailOAuth, message: Message) {
  if (/[\r\n]/.test(message.to) || /[\r\n]/.test(message.from)) {
    throw new Error("Endereço inválido para envio.");
  }

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: oauth.clientId,
      client_secret: oauth.clientSecret,
      refresh_token: oauth.refreshToken,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!tokenResponse.ok) throw new Error("Falha na autorização do Gmail", { cause: tokenResponse.status });

  const { access_token: accessToken } = accessTokenSchema.parse(await tokenResponse.json());
  const subject = Buffer.from(message.subject).toString("base64");
  const body = Buffer.from(message.text).toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
  const raw = Buffer.from([
    `From: ${message.from}`,
    `To: ${message.to}`,
    `Subject: =?UTF-8?B?${subject}?=`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    body,
    "",
  ].join("\r\n")).toString("base64url");

  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Falha no envio pelo Gmail", { cause: response.status });
}
