import { createApp } from "./app.js";
import { env } from "./config/env.js";

async function start() {
  const app = await createApp();

  try {
    await app.listen({
      host: "0.0.0.0",
      port: env.PORT,
    });
  } catch (error) {
    app.log.error(error, "Falha ao iniciar a API");
    process.exit(1);
  }
}

void start();



