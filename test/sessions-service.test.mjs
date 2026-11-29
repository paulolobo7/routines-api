import assert from "node:assert/strict";
import test from "node:test";
import { sessionsRepository } from "../src/modules/sessions/sessions.repository.ts";
import { sessionsService } from "../src/modules/sessions/sessions.service.ts";

const input = { type: "focus", durationMinutes: 25, clientSessionId: "24a5802d-fc68-4326-9aa1-c99a5a495927" };

test("registro bem-sucedido devolve a sessão persistida", async (t) => {
  const session = { ...input, userId: "conta", id: "ciclo" };
  const record = t.mock.method(sessionsRepository, "record", async () => ({ status: "created", session }));
  assert.deepEqual(await sessionsService.record("conta", input), session);
  assert.deepEqual(record.mock.calls[0].arguments, ["conta", input]);
});

for (const [status, statusCode, code] of [
  ["duplicate", 409, "SESSION_ALREADY_RECORDED"],
  ["missing-task", 404, "TASK_NOT_FOUND"],
]) {
  test(`resultado ${status} produz erro de domínio ${code}`, async (t) => {
    t.mock.method(sessionsRepository, "record", async () => ({ status }));
    await assert.rejects(sessionsService.record("conta", input), { statusCode, code });
  });
}

test("falhas inesperadas do repositório preservam a causa original", async (t) => {
  const error = new Error("Persistência indisponível");
  t.mock.method(sessionsRepository, "record", async () => { throw error; });
  await assert.rejects(sessionsService.record("conta", input), e => e === error);
});
