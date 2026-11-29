import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import process from "node:process";
import test from "node:test";

import { createApp } from "../src/app.ts";
import { prisma } from "../src/config/database.ts";

test("CRUD e importação de tarefas mantêm os dados separados por conta", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  const app = await createApp();
  const emails = [];
  t.after(async () => {
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
    await prisma.$disconnect();
  });

  async function createClient() {
    const email = randomUUID() + "@example.org";
    emails.push(email);
    const response = await app.inject({
      method: "POST", url: "/api/auth/sign-up/email",
      payload: { name: "Teste", email, password: randomUUID() },
    });
    assert.equal(response.statusCode, 200);
    const cookie = response.cookies.map(c => c.name + "=" + c.value).join("; ");
    return (method, url, payload) => app.inject({ method, url, headers: { cookie }, payload });
  }

  async function listIds(client) {
    const response = await client("GET", "/tasks");
    assert.equal(response.statusCode, 200);
    return response.json().data.map(task => task.id).sort();
  }

  const owner = await createClient();
  const other = await createClient();
  const created = await owner("POST", "/tasks", { title: "Ler capítulo" });
  assert.equal(created.statusCode, 201);
  const task = created.json().data;
  const path = "/tasks/" + task.id;
  assert.deepEqual(await listIds(owner), [task.id]);
  assert.deepEqual(await listIds(other), []);
  const updated = await owner("PUT", path, { completed: true });
  assert.equal(updated.statusCode, 200);
  assert.equal(updated.json().data.completed, true);
  assert.equal((await other("PUT", path, { completed: false })).statusCode, 404);
  assert.equal((await other("DELETE", path)).statusCode, 404);

  for (const field of ["timeSpentMinutes", "pomodorosCompleted"]) {
    const invalid = await owner("PUT", path, { [field]: 2 ** 31 });
    assert.equal(invalid.statusCode, 400);
    assert.equal(invalid.json().error.code, "VALIDATION_ERROR");
  }
  const tooManyMinutes = await owner("POST", "/tasks/sync", {
    tasks: [{ clientId: "fora-do-limite", title: "Importada", pomodorosNeeded: 1, timeSpentMinutes: 2 ** 31 }],
  });
  assert.equal(tooManyMinutes.statusCode, 400);
  assert.equal(tooManyMinutes.json().error.code, "VALIDATION_ERROR");
  assert.deepEqual(await listIds(owner), [task.id]);

  const titles = ["Primeira revisão", "Segunda revisão"];
  const responses = await Promise.all(titles.map(title => owner("PUT", path, { title })));
  for (const [index, response] of responses.entries()) {
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().data.title, titles[index]);
  }

  const batch = { tasks: [{ clientId: "123", title: "Revisar notas", pomodorosNeeded: 2 }] };
  async function sync(client, created, skipped) {
    const response = await client("POST", "/tasks/sync", batch);
    assert.equal(response.statusCode, 200);
    const data = response.json().data;
    assert.equal(data.created, created);
    assert.equal(data.skipped, skipped);
    assert.equal(data.tasks.length, 1);
    return data.tasks[0];
  }

  const { id: imported } = await sync(owner, 1, 0);
  const changes = { title: "Notas revisadas", completed: true, timeSpentMinutes: 25 };
  assert.equal((await owner("PUT", "/tasks/" + imported, changes)).statusCode, 200);
  const replayed = await sync(owner, 0, 1);
  assert.equal(replayed.id, imported);
  assert.equal(replayed.title, changes.title);
  assert.equal(replayed.completed, true);
  assert.equal(replayed.timeSpentMinutes, 25);
  const { id: otherImported } = await sync(other, 1, 0);
  assert.notEqual(otherImported, imported);
  assert.deepEqual(await listIds(owner), [task.id, imported].sort());
  assert.equal((await owner("DELETE", path)).statusCode, 204);
  assert.deepEqual(await listIds(owner), [imported]);
  assert.deepEqual(await listIds(other), [otherImported]);
});
