import { vi } from "vitest";

// Os testes dos serviços usam repositórios simulados; a integração exercita o Prisma real.
vi.mock("../../src/config/database.js", () => ({ prisma: {} }));
