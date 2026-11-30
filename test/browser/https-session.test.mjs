/* global fetch */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { chromium } from "playwright";

test("sessão em HTTPS usa cookie seguro entre origens locais", async (t) => {
  // O arquivo roda em processo isolado pelo node:test e usa o banco de testes.
  assert.equal(process.env.NODE_ENV, "test");
  const dir = await mkdtemp(join(tmpdir(), "routines-tls-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const key = join(dir, "key.pem");
  const cert = join(dir, "cert.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", key, "-out", cert],
  { stdio: "ignore" });
  const tls = { key: await readFile(key), cert: await readFile(cert) };

  async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      return closed;
    });
    return "https://127.0.0.1:" + server.address().port;
  }
  const origin = await listen(createServer(tls, (_, res) => res.end("<title>Teste HTTPS</title>")));
  const api = createServer(tls);
  const apiOrigin = await listen(api);
  process.env.NODE_ENV = "production";
  process.env.CLIENT_ORIGIN = origin;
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
  await app.ready();
  api.on("request", app.routing);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ ignoreHTTPSErrors: true });
  await page.goto(origin);
  const signup = await page.evaluate(async ({ apiOrigin, email, password }) => {
    const res = await fetch(apiOrigin + "/api/auth/sign-up/email", {
      method: "POST", credentials: "include", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Teste", email, password }),
    });
    return res.status;
  }, { apiOrigin, email, password: randomUUID() });
  assert.equal(signup, 200);
  const cookie = (await page.context().cookies(apiOrigin)).find(c => c.name.endsWith(".session_token"));
  assert.ok(cookie);
  assert.equal(cookie.secure, true);
  assert.equal(cookie.httpOnly, true);
  assert.equal(cookie.sameSite, "Strict");

  const profile = () => page.evaluate(async base => {
    const res = await fetch(base + "/users/me", { credentials: "include" });
    return { status: res.status, data: (await res.json()).data };
  }, apiOrigin);
  const me = await profile();
  assert.equal(me.status, 200);
  assert.equal(me.data.email, email);
  const logout = await page.evaluate(async base =>
    (await fetch(base + "/api/auth/sign-out", { method: "POST", credentials: "include" })).status, apiOrigin);
  assert.equal(logout, 200);
  assert.equal((await profile()).status, 401);
});
