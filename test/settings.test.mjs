import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import test from "node:test";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/config/database.ts";

test("preferências persistem por usuário e preservam o fuso omitido", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  const app = await createApp();
  const email = randomUUID() + "@example.org";
  t.after(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
    await prisma.$disconnect();
  });
  assert.equal((await app.inject("/settings")).statusCode, 401);
  const signup = await app.inject({ method: "POST", url: "/api/auth/sign-up/email",
    payload: { name: "Teste", email, password: randomUUID() } });
  assert.equal(signup.statusCode, 200);
  const headers = { cookie: signup.cookies.map(c => c.name + "=" + c.value).join("; ") };
  const get = async () => (await app.inject({ url: "/settings", headers })).json().data;
  const put = payload => app.inject({ method: "PUT", url: "/settings", headers, payload });
  const defaults = { focusDuration: 25, shortBreakDuration: 5, longBreakDuration: 15 };
  assert.deepEqual(await get(), { ...defaults, timezone: "UTC" });
  assert.equal((await put({ ...defaults, timezone: "America/Sao_Paulo" })).statusCode, 200);
  assert.equal((await put({ ...defaults, focusDuration: 45 })).statusCode, 200);
  assert.equal((await put({ ...defaults, timezone: "Invalid/Zone" })).statusCode, 400);
  assert.equal((await put({ ...defaults, focusDuration: 181 })).statusCode, 400);
  assert.deepEqual(await get(), { ...defaults, focusDuration: 45, timezone: "America/Sao_Paulo" });
});
