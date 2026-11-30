import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { sessionsRepository } from "../../src/modules/sessions/sessions.repository.ts";
import { sessionsService } from "../../src/modules/sessions/sessions.service.ts";

const input = { type: "focus", durationMinutes: 25, clientSessionId: "24a5802d-fc68-4326-9aa1-c99a5a495927" };

test("registro bem-sucedido devolve a sessão persistida", async () => {
  const session = { ...input, userId: "conta", id: "ciclo" };
  const record = vi.spyOn(sessionsRepository, "record").mockImplementation(async () => ({ status: "created", session }));
  assert.deepEqual(await sessionsService.record("conta", input), session);
  assert.deepEqual(record.mock.calls[0], ["conta", input]);
});

for (const [status, statusCode, code] of [
  ["duplicate", 409, "SESSION_ALREADY_RECORDED"],
  ["missing-task", 404, "TASK_NOT_FOUND"],
]) {
  test(`resultado ${status} produz erro de domínio ${code}`, async () => {
    vi.spyOn(sessionsRepository, "record").mockImplementation(async () => ({ status }));
    await assert.rejects(sessionsService.record("conta", input), { statusCode, code });
  });
}

test("falhas inesperadas do repositório preservam a causa original", async () => {
  const error = new Error("Persistência indisponível");
  vi.spyOn(sessionsRepository, "record").mockImplementation(async () => { throw error; });
  await assert.rejects(sessionsService.record("conta", input), e => e === error);
});
