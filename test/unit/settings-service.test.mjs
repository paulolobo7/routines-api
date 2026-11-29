import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { settingsRepository } from "../../src/modules/settings/settings.repository.ts";
import { settingsService } from "../../src/modules/settings/settings.service.ts";

const durations = { focusDuration: 40, shortBreakDuration: 7, longBreakDuration: 20 };

test("preferências ausentes retornam os padrões sem gravar", async () => {
  vi.spyOn(settingsRepository, "get").mockImplementation(async () => null);
  const save = vi.spyOn(settingsRepository, "save").mockImplementation(() => assert.fail("gravação inesperada"));
  assert.deepEqual(await settingsService.get("usuario"), {
    focusDuration: 25, shortBreakDuration: 5, longBreakDuration: 15, timezone: "UTC",
  });
  assert.equal(save.mock.calls.length, 0);
});

test("fuso desconhecido é rejeitado antes da persistência", async () => {
  vi.spyOn(settingsRepository, "supportsTimezone").mockImplementation(async () => false);
  vi.spyOn(settingsRepository, "save").mockImplementation(() => assert.fail("gravação inesperada"));
  await assert.rejects(settingsService.save("usuario", { ...durations, timezone: "Invalido" }),
    { code: "INVALID_TIMEZONE", statusCode: 400 });
});

test("atualizar durações envia apenas os campos informados", async () => {
  vi.spyOn(settingsRepository, "supportsTimezone").mockImplementation(() => assert.fail("consulta inesperada"));
  const saved = { ...durations, timezone: "America/Sao_Paulo" };
  const save = vi.spyOn(settingsRepository, "save").mockImplementation(async () => saved);
  assert.deepEqual(await settingsService.save("usuario", durations), saved);
  assert.deepEqual(save.mock.calls[0], ["usuario", durations]);
});
