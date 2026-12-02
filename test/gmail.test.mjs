import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";

import { sendGmailMessage } from "../src/shared/utils/gmail.ts";

const credentials = {
  clientId: "oauth-client",
  clientSecret: "oauth-secret",
  refreshToken: "refresh-token",
};
const message = {
  from: "sender@example.org",
  to: "user@example.org",
  subject: "Recuperação de senha",
  text: "Abra o link https://example.org/redefinir-senha#token=teste",
};

test("usa o OAuth do Gmail e codifica o e-mail de recuperação em MIME", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch");
  fetch.mock.mockImplementationOnce(async (url, request) => {
    assert.equal(url, "https://oauth2.googleapis.com/token");
    assert.equal(request.body.get("grant_type"), "refresh_token");
    assert.equal(request.body.get("refresh_token"), credentials.refreshToken);
    return globalThis.Response.json({ access_token: "token-de-acesso" });
  });
  fetch.mock.mockImplementationOnce(async (url, request) => {
    assert.equal(url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    assert.equal(request.headers.Authorization, "Bearer token-de-acesso");
    const mime = Buffer.from(JSON.parse(request.body).raw, "base64url").toString();
    const [headers, body] = mime.split("\r\n\r\n");
    assert.match(headers, /^From: sender@example\.org\r\nTo: user@example\.org\r\n/);
    assert.equal(Buffer.from(headers.match(/Subject: =\?UTF-8\?B\?(.+?)\?=/)[1], "base64").toString(), message.subject);
    assert.equal(Buffer.from(body, "base64").toString(), message.text);
    return globalThis.Response.json({ id: "mensagem-de-teste" });
  }, 1);

  await sendGmailMessage(credentials, message);
  assert.equal(fetch.mock.callCount(), 2);
});

test("encerra o envio se o Google rejeitar a renovação do token", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => globalThis.Response.json({}, { status: 401 }));
  await assert.rejects(sendGmailMessage(credentials, message), { cause: 401 });
  assert.equal(fetch.mock.callCount(), 1);
});
