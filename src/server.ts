import { createApp } from "./app.js";
import { prisma } from "./config/database.js";
import { env } from "./config/env.js";

async function start() {
  const app = await createApp();
  app.addHook("onClose", () => prisma.$disconnect());

  try {
    await app.listen({ host: "0.0.0.0", port: env.PORT });
  } catch (error) {
    app.log.error(error, "Falha ao iniciar a API");
    process.exitCode = 1;
    await app.close();
    return;
  }

  let closing = false;
  async function shutdown(signal: NodeJS.Signals) {
    if (closing) return;
    closing = true;
    app.log.info({ signal }, "Encerrando a API");
    try {
      await app.close();
    } catch (error) {
      app.log.error(error, "Falha ao encerrar a API");
      process.exitCode = 1;
    }
  }
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

void start();
