import assert from "node:assert/strict";
import test from "node:test";
import { settingsRepository } from "../src/modules/settings/settings.repository.ts";
import { settingsService } from "../src/modules/settings/settings.service.ts";

const durations = { focusDuration: 40, shortBreakDuration: 7, longBreakDuration: 20 };

test("preferências ausentes retornam os padrões sem gravar", async (t) => {
  t.mock.method(settingsRepository, "get", async () => null);
  const save = t.mock.method(settingsRepository, "save", () => assert.fail("gravação inesperada"));
  assert.deepEqual(await settingsService.get("usuario"), {
    focusDuration: 25, shortBreakDuration: 5, longBreakDuration: 15, timezone: "UTC",
  });
  assert.equal(save.mock.callCount(), 0);
});

test("fuso desconhecido é rejeitado antes da persistência", async (t) => {
  t.mock.method(settingsRepository, "supportsTimezone", async () => false);
  t.mock.method(settingsRepository, "save", () => assert.fail("gravação inesperada"));
  await assert.rejects(settingsService.save("usuario", { ...durations, timezone: "Invalido" }),
    { code: "INVALID_TIMEZONE", statusCode: 400 });
});

test("atualizar durações envia apenas os campos informados", async (t) => {
  t.mock.method(settingsRepository, "supportsTimezone", () => assert.fail("consulta inesperada"));
  const saved = { ...durations, timezone: "America/Sao_Paulo" };
  const save = t.mock.method(settingsRepository, "save", async () => saved);
  assert.deepEqual(await settingsService.save("usuario", durations), saved);
  assert.deepEqual(save.mock.calls[0].arguments, ["usuario", durations]);
});
