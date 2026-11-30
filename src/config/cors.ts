import type { FastifyCorsOptions } from "@fastify/cors";

import { env } from "./env.js";

export const corsOptions: FastifyCorsOptions = {
  origin: env.CLIENT_ORIGIN,
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "DELETE"],
};
