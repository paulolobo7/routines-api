import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import test from "node:test";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/config/database.ts";
import { getStats } from "../src/modules/sessions/stats.service.ts";

test("estatísticas respeitam usuário, dias civis, dias ativos e lacunas", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  const app = await createApp();
  const email = randomUUID() + "@example.org";
  const otherEmail = randomUUID() + "@example.org";
  t.after(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [email, otherEmail] } } });
    await app.close();
    await prisma.$disconnect();
  });
  assert.equal((await app.inject("/sessions/stats")).statusCode, 401);
  const signup = await app.inject({ method: "POST", url: "/api/auth/sign-up/email",
    payload: { name: "Teste", email, password: randomUUID() } });
  assert.equal(signup.statusCode, 200);
  const userId = signup.json().user.id;
  const headers = { cookie: signup.cookies.map(c => c.name + "=" + c.value).join("; ") };
  const empty = await app.inject({ url: "/sessions/stats", headers });
  assert.equal(empty.statusCode, 200);
  assert.equal(empty.json().data.streak, 0);
  assert.deepEqual(empty.json().data.last7Days.map(d => d.minutes), Array(7).fill(0));

  await prisma.timerSettings.create({ data: { userId, timezone: "America/Sao_Paulo" } });
  const other = await prisma.user.create({ data: { email: otherEmail } });
  const cycle = (completedAt, type, durationMinutes, owner = userId) => ({
    userId: owner, completedAt: new Date(completedAt), type, durationMinutes, clientSessionId: randomUUID(),
  });
  await prisma.focusSession.createMany({ data: [
    cycle("2026-11-10T18:00Z", "focus", 60),
    cycle("2026-11-25T02:59Z", "focus", 30),
    cycle("2026-11-26T02:59Z", "focus", 20),
    cycle("2026-11-26T03:00Z", "focus", 10),
    cycle("2026-11-26T03:10Z", "shortBreak", 5),
    cycle("2026-11-26T03:10Z", "focus", 90, other.id),
  ] });
  const stats = await getStats(userId, new Date("2026-11-26T04:00Z"));
  assert.deepEqual(stats, {
    focusTimeToday: "10m", sessionsToday: 2, focusSessionsToday: 1, averagePerDay: "30m", streak: 3,
    last7Days: ["sex.", "sáb.", "dom.", "seg.", "ter.", "qua.", "qui."].map((day, i) =>
      ({ day, minutes: [0, 0, 0, 0, 30, 20, 10][i] })),
  });
  assert.equal((await getStats(userId, new Date("2026-11-27T04:00Z"))).streak, 3);
  assert.equal((await getStats(userId, new Date("2026-11-28T04:00Z"))).streak, 0);
});
