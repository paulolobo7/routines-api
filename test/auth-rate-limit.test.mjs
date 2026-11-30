import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.ts";

test("o limite de autenticação devolve 429 e preserva o acesso ao health check", async (t) => {
  const app = await createApp();
  t.after(() => app.close());
  const session = () => app.inject("/api/auth/get-session");

  for (let request = 0; request < 10; request++) {
    assert.equal((await session()).statusCode, 200);
  }
  const limited = await session();
  assert.equal(limited.statusCode, 429);
  assert.ok(Number(limited.headers["retry-after"]) > 0);
  assert.equal((await app.inject("/health")).statusCode, 200);
});
