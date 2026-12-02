import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import { URL, URLSearchParams } from "node:url";
import test from "node:test";

test("recupera a conta uma vez e encerra as sessões anteriores", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  process.env.RESEND_API_KEY = "chave-de-teste";
  process.env.RESET_EMAIL_FROM = "contas@example.org";
  const { createApp } = await import("../src/app.ts");
  const { prisma } = await import("../src/config/database.ts");
  const app = await createApp();
  const email = randomUUID() + "@example.org";
  const password = randomUUID();
  const newPassword = randomUUID();
  const messages = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    messages.push(JSON.parse(init.body));
    return new globalThis.Response("{}", { status: 200 });
  });
  t.after(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
    await prisma.$disconnect();
  });
  const post = (path, payload) => app.inject({
    method: "POST", url: "/api/auth/" + path, payload,
    headers: { origin: process.env.CLIENT_ORIGIN },
  });

  const signup = await post("sign-up/email", { email, password, name: "Teste" });
  assert.equal(signup.statusCode, 200);
  const session = signup.cookies.find(cookie => cookie.name.endsWith(".session_token"));
  const unknown = await post("request-password-reset", { email: randomUUID() + "@example.org" });
  assert.equal(messages.length, 0);
  const known = await post("request-password-reset", { email });
  assert.equal(known.statusCode, 200);
  assert.equal(unknown.statusCode, 200);
  assert.deepEqual(known.json(), unknown.json());
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].to, [email]);
  const link = new URL(messages[0].text.split("\n\n")[1]);
  assert.equal(link.origin, new URL(process.env.CLIENT_ORIGIN).origin);
  assert.equal(link.pathname, "/redefinir-senha");
  const token = new URLSearchParams(link.hash.slice(1)).get("token");
  assert.ok(token);
  assert.equal((await post("reset-password", { token, newPassword })).statusCode, 200);
  assert.equal((await post("reset-password", { token, newPassword })).json().code, "INVALID_TOKEN");
  assert.equal((await app.inject({
    url: "/users/me", headers: { cookie: session.name + "=" + session.value },
  })).statusCode, 401);
  assert.equal((await post("sign-in/email", { email, password })).statusCode, 401);
  assert.equal((await post("sign-in/email", { email, password: newPassword })).statusCode, 200);
});
