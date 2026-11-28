import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/app.ts";

test("Swagger UI expõe o contrato das rotas de domínio", async (t) => {
  const app = await createApp();
  t.after(() => app.close());
  const page = await app.inject("/docs/");
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /swagger-ui/i);
  const result = await app.inject("/docs/json");
  assert.equal(result.statusCode, 200);
  const spec = result.json();
  assert.equal(spec.openapi, "3.0.3");
  assert.deepEqual(Object.keys(spec.paths).sort(), [
    "/health", "/sessions", "/sessions/stats", "/settings", "/tasks", "/tasks/sync", "/tasks/{id}", "/users/me",
  ]);
  const sessions = spec.paths["/sessions"].post;
  assert.deepEqual(sessions.security, [{ sessionCookie: [] }]);
  assert.ok(sessions.responses["201"]);
  assert.ok(sessions.responses["409"]);
  const body = sessions.requestBody.content["application/json"].schema;
  assert.equal(body.properties.durationMinutes.maximum, 180);
  assert.ok(body.required.includes("clientSessionId"));
  assert.equal(spec.paths["/tasks/{id}"].delete.parameters[0].in, "path");
});
