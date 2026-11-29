/* global fetch */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import process from "node:process";
import test from "node:test";
import { chromium } from "playwright";

test("Chromium aplica CORS e usa o cookie de sessão entre origens locais", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");

  async function pageOrigin() {
    const server = createServer((_, res) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<!doctype html><title>Teste de sessão</title>");
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    return "http://127.0.0.1:" + server.address().port;
  }

  const allowedOrigin = await pageOrigin();
  const otherOrigin = await pageOrigin();
  const apiOrigin = "http://127.0.0.1:" + process.env.PORT;
  process.env.CLIENT_ORIGIN = allowedOrigin;
  process.env.BETTER_AUTH_URL = apiOrigin;
  const { createApp } = await import("../../src/app.ts");
  const { prisma } = await import("../../src/config/database.ts");
  const app = await createApp();
  const email = randomUUID() + "@example.org";
  t.after(async () => {
    await app.close();
    await prisma.user.deleteMany({ where: { email } });
    await prisma.$disconnect();
  });
  await app.listen({ host: "127.0.0.1", port: Number(process.env.PORT) });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(allowedOrigin);

  const signupStatus = await page.evaluate(async ({ apiOrigin, email, password }) => {
    const response = await fetch(apiOrigin + "/api/auth/sign-up/email", {
      method: "POST", credentials: "include", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Teste", email, password }),
    });
    return response.status;
  }, { apiOrigin, email, password: randomUUID() });
  assert.equal(signupStatus, 200);

  async function profile(credentials) {
    return page.evaluate(async ({ apiOrigin, credentials }) => {
      const response = await fetch(apiOrigin + "/users/me", { credentials });
      return { status: response.status, body: await response.json() };
    }, { apiOrigin, credentials });
  }
  const authenticated = await profile("include");
  assert.equal(authenticated.status, 200);
  assert.equal(authenticated.body.data.email, email);
  assert.equal((await profile("omit")).status, 401);

  // O navegador faz o preflight antes de permitir PUT e DELETE da origem do front.
  const created = await page.evaluate(async origin => {
    const response = await fetch(origin + "/tasks", {
      method: "POST", credentials: "include", headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Tarefa para o teste de CORS" }),
    });
    return { status: response.status, task: (await response.json()).data };
  }, apiOrigin);
  assert.equal(created.status, 201);
  const taskUrl = apiOrigin + "/tasks/" + created.task.id;
  const updated = await page.evaluate(async url => {
    const response = await fetch(url, {
      method: "PUT", credentials: "include", headers: { "content-type": "application/json" },
      body: JSON.stringify({ completed: true }),
    });
    return { status: response.status, task: (await response.json()).data };
  }, taskUrl);
  assert.equal(updated.status, 200);
  assert.equal(updated.task.completed, true);
  const deleted = await page.evaluate(async url =>
    (await fetch(url, { method: "DELETE", credentials: "include" })).status, taskUrl);
  assert.equal(deleted, 204);

  await page.goto(otherOrigin);
  await assert.rejects(profile("include"), /Failed to fetch/);
  await page.goto(allowedOrigin);
  assert.equal((await profile("include")).status, 200);
});
