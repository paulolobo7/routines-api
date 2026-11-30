import assert from "node:assert/strict";
import { test } from "vitest";
import { summarizeDays } from "../../src/modules/sessions/stats.service.ts";

// Domingo como referência para exercitar a virada da semana.
function day(daysAgo, minutes, focusSessions, sessions = focusSessions) {
  return { daysAgo, minutes, sessions, focusSessions, todayWeekday: 0 };
}

test("pausas hoje contam como sessões e preservam a sequência de ontem", () => {
  const stats = summarizeDays([day(0, 0, 0, 2), day(1, 120, 3), day(2, 1, 1)]);
  assert.equal(stats.sessionsToday, 2);
  assert.equal(stats.focusSessionsToday, 0);
  assert.equal(stats.focusTimeToday, "0m");
  assert.equal(stats.streak, 2);
  assert.equal(stats.averagePerDay, "1h 1m");
});

test("dias antigos entram na média, fora da janela de sete dias", () => {
  const stats = summarizeDays([day(7, 180, 2), day(0, 60, 1), day(6, 30, 1)]);
  assert.equal(stats.focusTimeToday, "1h");
  assert.equal(stats.streak, 1);
  assert.equal(stats.averagePerDay, "1h 30m");
  assert.deepEqual(stats.last7Days, [
    { day: "seg.", minutes: 30 }, { day: "ter.", minutes: 0 }, { day: "qua.", minutes: 0 },
    { day: "qui.", minutes: 0 }, { day: "sex.", minutes: 0 }, { day: "sáb.", minutes: 0 },
    { day: "dom.", minutes: 60 },
  ]);
});
