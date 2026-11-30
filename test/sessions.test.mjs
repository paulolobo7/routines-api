import process from "node:process";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createApp } from "../src/app.ts";
import { prisma } from "../src/config/database.ts";

test("POST /sessions registra cada ciclo uma vez por usuário", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  const app = await createApp();
  const users = [];
  t.after(async () => {
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await app.close();
    await prisma.$disconnect();
  });
  async function signUp() {
    const result = await app.inject({
      method: "POST", url: "/api/auth/sign-up/email",
      payload: { name: "Teste", email: `${randomUUID()}@example.org`, password: randomUUID() },
    });
    assert.equal(result.statusCode, 200);
    users.push(result.json().user.id);
    return result.cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
  }
  const owner = await signUp();
  const other = await signUp();
  const task = await prisma.task.create({ data: { userId: users[0], title: "Teste" } });
  const input = { taskId: task.id, clientSessionId: randomUUID(), type: "focus", durationMinutes: 25 };
  const post = (cookie, payload) => app.inject({
    method: "POST", url: "/sessions", headers: { cookie }, payload,
  });
  assert.equal((await post("", input)).statusCode, 401);
  assert.equal((await post(owner, { ...input, durationMinutes: 0 })).statusCode, 400);
  assert.equal((await post(other, input)).statusCode, 404);
  const concurrent = await Promise.all([post(owner, input), post(owner, input)]);
  assert.deepEqual(concurrent.map(r => r.statusCode).sort(), [201, 409]);
  assert.equal((await post(other, { ...input, taskId: null })).statusCode, 201);
  assert.equal((await post(owner, { ...input, clientSessionId: randomUUID(), type: "shortBreak" })).statusCode, 201);
  await prisma.task.update({ where: { id: task.id }, data: { pomodorosNeeded: 2 } });
  const more = await Promise.all(Array.from({ length: 2 }, () =>
    post(owner, { ...input, clientSessionId: randomUUID() })));
  assert.deepEqual(more.map(response => response.statusCode), [201, 201]);
  const updated = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
  assert.equal(updated.pomodorosCompleted, 2);
  assert.equal(updated.timeSpentMinutes, 75);
  assert.equal(await prisma.focusSession.count({ where: { taskId: task.id } }), 4);
});
