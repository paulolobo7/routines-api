import assert from "node:assert/strict";
import test from "node:test";

import { createApp } from "../src/app.ts";

test("GET /health responde publicamente com o estado da API e o identificador da requisição", async (t) => {
  const app = await createApp();
  t.after(() => app.close());

  const response = await app.inject({ method: "GET", url: "/health" });

  assert.equal(response.statusCode, 200);
  assert.match(response.headers["content-type"], /^application\/json\b/);
  assert.deepEqual(response.json(), { data: { status: "ok" } });
  assert.match(response.headers["x-request-id"], /\S/);
});
