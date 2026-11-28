import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import test from "node:test";

import { createApp } from "../src/app.ts";
import { prisma } from "../src/config/database.ts";

test("cadastro e login abrem sessões e logout encerra o acesso ao perfil", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  const app = await createApp();
  const email = randomUUID() + "@example.org";
  const password = randomUUID();
  t.after(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
    await prisma.$disconnect();
  });

  function post(path, payload, cookie) {
    const headers = { origin: process.env.CLIENT_ORIGIN };
    if (cookie) headers.cookie = cookie;
    return app.inject({ method: "POST", url: "/api/auth/" + path, headers, payload });
  }

  const profile = cookie => app.inject({ url: "/users/me", headers: { cookie } });
  function sessionCookie(response) {
    const cookie = response.cookies.find(c => c.name.endsWith(".session_token"));
    assert.ok(cookie?.value, "O cliente deve receber um cookie de sessão");
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.sameSite.toLowerCase(), "strict");
    return cookie.name + "=" + cookie.value;
  }

  const signup = await post("sign-up/email", { name: "Teste", email, password });
  assert.equal(signup.statusCode, 200);
  const userId = signup.json().user.id;
  const firstCookie = sessionCookie(signup);
  const firstProfile = await profile(firstCookie);
  assert.equal(firstProfile.statusCode, 200);
  assert.equal(firstProfile.json().data.email, email);

  assert.equal((await post("sign-out", {}, firstCookie)).statusCode, 200);
  assert.equal((await profile(firstCookie)).statusCode, 401);

  const login = await post("sign-in/email", { email, password });
  assert.equal(login.statusCode, 200);
  const nextCookie = sessionCookie(login);
  const nextProfile = await profile(nextCookie);
  assert.equal(nextProfile.statusCode, 200);
  assert.equal(nextProfile.json().data.id, userId);
  assert.equal((await profile(firstCookie)).statusCode, 401);
});

test("login devolve o mesmo erro para senha incorreta e e-mail sem cadastro", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  const app = await createApp();
  const email = randomUUID() + "@example.org";
  t.after(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
    await prisma.$disconnect();
  });

  const headers = { origin: process.env.CLIENT_ORIGIN };
  const signup = await app.inject({
    method: "POST", url: "/api/auth/sign-up/email", headers,
    payload: { name: "Teste", email, password: randomUUID() },
  });
  assert.equal(signup.statusCode, 200);

  const incorrectPassword = randomUUID();
  async function loginError(address) {
    const response = await app.inject({
      method: "POST", url: "/api/auth/sign-in/email", headers,
      payload: { email: address, password: incorrectPassword },
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.cookies.some(cookie => cookie.name.endsWith(".session_token")), false);
    return response.json();
  }

  const wrongPassword = await loginError(email);
  const unknownEmail = await loginError(randomUUID() + "@example.org");
  assert.equal(wrongPassword.code, "INVALID_EMAIL_OR_PASSWORD");
  assert.deepEqual(unknownEmail, wrongPassword);
});
