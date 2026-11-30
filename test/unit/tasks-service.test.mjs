import assert from "node:assert/strict";
import { test, vi } from "vitest";

import { tasksRepository } from "../../src/modules/tasks/tasks.repository.ts";
import { tasksService } from "../../src/modules/tasks/tasks.service.ts";

test("sincronizar um lote vazio não acessa o repositório", async () => {
  vi.spyOn(tasksRepository, "importMany").mockImplementation(() => assert.fail("importação inesperada"));
  assert.deepEqual(await tasksService.sync("conta", { tasks: [] }), {
    created: 0, skipped: 0, tasks: [],
  });
});

test("cada entrada repetida do lote conta como ignorada", async () => {
  const input = { clientId: "123", title: "Teste", pomodorosNeeded: 1 };
  const existing = { ...input, id: "tarefa" };
  const batch = [input, input, input];
  const imported = vi.spyOn(tasksRepository, "importMany").mockImplementation(async () => ({
    created: 1, tasks: [existing],
  }));
  assert.deepEqual(await tasksService.sync("conta", { tasks: batch }), {
    created: 1, skipped: 2, tasks: [existing],
  });
  assert.deepEqual(imported.mock.calls[0], ["conta", batch]);
});

test("falha de persistência não é convertida em sucesso parcial", async () => {
  const error = new Error("Falha ao gravar");
  vi.spyOn(tasksRepository, "importMany").mockImplementation(async () => { throw error; });
  await assert.rejects(tasksService.sync("conta", {
    tasks: [{ clientId: "123", title: "Teste", pomodorosNeeded: 1 }],
  }), e => e === error);
});
