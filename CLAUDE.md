# CLAUDE.md — routines-api

Guia de padrões e decisões do projeto. Seguir estritamente — não inventar nada fora daqui sem avisar o dev.

> Fonte detalhada: pasta `docs/` (`api-technical-docs.md`, `api-roadmap.md`, `api-local-setup.md`, `api-docker-setup.md`, `api-skills-and-observations.md`). Este arquivo resume as decisões canônicas; em caso de dúvida de detalhe, checar `docs/`.

---

## Stack

| Ferramenta | Versão / Detalhe |
|---|---|
| Runtime | Node.js 24 |
| Framework | Fastify |
| Linguagem | TypeScript (strict mode) |
| ORM | Prisma |
| Banco | PostgreSQL 16 (via Docker) |
| Validação | Zod (exclusivamente no middleware) |
| Auth | **Better Auth** — sessão via cookie `HttpOnly` (substituiu o plano antigo de JWT manual access/refresh) |
| Package manager | pnpm |
| Testes | ❌ fora do escopo atual (previsto na Fase 6) |

---

## Estrutura de pastas

```
src/
├── modules/
│   ├── users/
│   ├── tasks/
│   ├── sessions/       ← registro de ciclos (FocusSession) e stats
│   └── settings/
├── shared/
│   ├── middlewares/
│   │   ├── auth.middleware.ts      ← extrai a sessão via auth.api.getSession(request)
│   │   └── rateLimiter.middleware.ts
│   ├── errors/
│   │   ├── AppError.ts
│   │   └── errorHandler.ts
│   └── utils/
│       └── auth.ts     ← inicialização do Better Auth (adapter do Prisma, secrets, trustedOrigins)
├── config/
│   ├── env.ts          ← valida todas as env vars ao iniciar (Zod)
│   ├── database.ts
│   └── cors.ts
└── server.ts
prisma/
├── schema.prisma
└── migrations/
```

**Nota sobre auth:** não existe módulo `src/modules/auth/` com controller/service/repository próprios. O Better Auth gera e expõe suas próprias rotas sob `/api/auth/*` a partir da inicialização em `src/shared/utils/auth.ts`; o back-end não implementa login/registro manualmente. `auth.middleware.ts` só protege rotas de domínio (tasks, sessions, settings) validando a sessão ativa.

---

## Camadas — responsabilidades

| Camada | Faz | Nunca faz |
|---|---|---|
| Controller | Recebe request → chama service → retorna response | Lógica de negócio |
| Service | Toda lógica de negócio e regras | Acessar Prisma diretamente |
| Repository | Única camada que usa Prisma | Lógica de negócio |
| Schema (Zod) | Define e valida formato dos inputs | Ser chamado dentro do service |
| Middleware | Auth (Better Auth), validação, rate-limit | Conter lógica de domínio |

---

## Entidades (Prisma)

Divididas em duas frentes: tabelas exigidas pelo **Better Auth** e tabelas de domínio da aplicação.

```
// Exigidas pelo Better Auth
User          → id (UUID), name?, email, emailVerified, image?, createdAt, updatedAt
Session       → id, userId, token, expiresAt, ipAddress?, userAgent?, createdAt, updatedAt
Account       → id, userId, providerId, accountId, accessToken?, refreshToken?, idToken?, expiresAt?, password?, createdAt, updatedAt
Verification  → id, identifier, value, expiresAt, createdAt?, updatedAt?

// Domínio da aplicação
Task          → id, userId, title, pomodorosNeeded, pomodorosCompleted, timeSpentMinutes, completed, createdAt, updatedAt
FocusSession  → id, userId, taskId?, type (focus/shortBreak/longBreak), durationMinutes, completedAt
TimerSettings → id, userId (1-to-1, @unique), focusDuration, shortBreakDuration, longBreakDuration
```

**Resolução de nomenclatura:** o Better Auth usa nativamente o nome `Session` para controlar login. Para evitar conflito de import no Prisma Client, o registro de ciclos Pomodoro é modelado como `FocusSession` (não `Session`).

Todos os IDs são UUID. Datas em UTC. Cascade delete em todas as relações com `User`. Definições completas dos models em `docs/api-technical-docs.md`.

---

## Padrão de response da API

**Sucesso:**
```json
{ "data": { ... } }
{ "data": [ ... ] }
```

**Erro:**
```json
{ "error": { "code": "TASK_NOT_FOUND", "message": "Tarefa não encontrada" } }
```

Erros de auth sempre retornam mensagem genérica (não revelar se email existe).

---

## Autenticação (Better Auth)

- Sessão via cookie `HttpOnly` + `secure` + `sameSite=strict`, gerenciada pelo Better Auth (sem JWT manual, sem refresh token separado).
- Adapter do Prisma configurado em `src/shared/utils/auth.ts`.
- Env vars obrigatórias: `BETTER_AUTH_SECRET` (32+ bytes, gerar com `openssl rand -hex 32`) e `BETTER_AUTH_URL`, além de `trustedOrigins` apontando para a origem do front-end.
- Rotas de auth (`register`, `login`, `logout`, etc.) são geradas automaticamente pelo Better Auth sob o prefixo `/api/auth/*` — não são implementadas manualmente.
- Rota protegida usa `auth.middleware.ts`, que extrai e valida a sessão com `auth.api.getSession(request)`.
- Hash de senha e demais credenciais são gerenciados internamente pelo Better Auth (tabela `Account`) — não há utilitário `hash.ts` próprio.

---

## Endpoints planejados

```
POST   /api/auth/sign-up/email  ← gerenciado pelo Better Auth (cadastro)
POST   /api/auth/sign-in/email  ← gerenciado pelo Better Auth (login)
POST   /api/auth/sign-out       ← gerenciado pelo Better Auth (logout)
GET    /api/auth/get-session    ← gerenciado pelo Better Auth (sessão atual)

GET    /users/me

GET    /tasks
POST   /tasks
PUT    /tasks/:id
DELETE /tasks/:id

POST   /sessions
GET    /sessions/stats        ← retorna dados já calculados para o frontend

GET    /settings
PUT    /settings
```

---

## Stats — lógica que vive no backend

Campos que o endpoint `GET /sessions/stats` deve retornar:
```
focusTimeToday      → "4h 25m"
sessionsToday       → number
focusSessionsToday  → number
streak              → number (dias consecutivos com foco)
averagePerDay       → "3h 45m"
last7Days           → [{ day: "seg.", minutes: number }, ...]
```

Ao registrar uma sessão `focus` com `taskId`, o backend deve incrementar `timeSpentMinutes` na task correspondente.

Pontos de atenção de performance e timezone (índice composto em `FocusSession`, idempotência via `clientSessionId`, cálculo de streak por timezone do usuário) documentados em `docs/api-skills-and-observations.md`.

---

## Valores padrão (TimerSettings)

```
focusDuration:      25 (minutos)
shortBreakDuration:  5 (minutos)
longBreakDuration:  15 (minutos)
```

---

## Segurança

- `@fastify/helmet` em todas as rotas
- `@fastify/rate-limit` (geral + mais restrito em `/api/auth/*`)
- CORS configurado para aceitar apenas a origem do frontend, com `credentials: true` (necessário para cookies do Better Auth)
- Credenciais e hash de senha ficam sob responsabilidade do Better Auth — nunca reimplementar manualmente
- Nunca logar senha, token ou dado sensível
- Variáveis de ambiente validadas com Zod no `config/env.ts` — app não sobe se faltar alguma

---

## Docker

- `docker-compose.yml` → ambiente de desenvolvimento (PostgreSQL 16 + volume persistente)
- `docker-compose.prod.yml` → produção (a definir na Fase 6)
- `Dockerfile` → multi-stage build (a definir na Fase 6)
- Banco de dados SOMENTE via Docker — não instalar PostgreSQL localmente

---

## Roadmap

- **Fase 1** ✅ concluída (código) — Fundação: Fastify + Zod + Prisma + PostgreSQL (Docker), banco migrado, `database.ts`, `cors.ts`, `AppError`/`errorHandler`, ESLint. Único item adiado: teste automatizado de `/health` (exige Vitest, previsto na Fase 6)
- **Fase 2** ⚪ não iniciada — Autenticação Segura (Better Auth + cookies)
- **Fase 3** ⚪ não iniciada — Piloto de Tasks (CRUD + sincronização com o front-end)
- **Fase 4** ⚪ não iniciada — Registro de Sessões (FocusSession) & Stats
- **Fase 5** ⚪ não iniciada — Configurações do Temporizador (TimerSettings)
- **Fase 6** ⚪ não iniciada — Documentação (Swagger), Testes & Deploy

Checklists detalhados de cada fase em `docs/api-roadmap.md`.

---

## ⏸️ Checkpoint — onde paramos

> Checkpoint detalhado e acionável em `spec/task.md`; o retrato completo do estado real do código está em `spec/spec.md`. Atualizado em 09/11/2026.

**Fase 1 — concluído:**
- [x] Dependências instaladas (incluindo `better-auth`; `bcrypt` e `jsonwebtoken` removidos) e lockfile sincronizado
- [x] `tsconfig.json` (strict mode)
- [x] Scripts do `package.json`: `dev` (com `--env-file=.env`), `build`, `start`, `typecheck`, `lint`, `db:migrate`, `db:generate`, `db:studio`
- [x] `compose.yaml` com PostgreSQL 16 + healthcheck
- [x] `.env` e `.env.example` (este último saiu do `.gitignore`)
- [x] `src/config/env.ts` validando as 6 variáveis com Zod
- [x] `src/config/database.ts` — `PrismaClient` com `@prisma/adapter-pg`
- [x] `src/config/cors.ts` — origem exata do front + `credentials: true`
- [x] `src/shared/errors/AppError.ts` e `errorHandler.ts` — formato `{ error: { code, message, details?, requestId } }`; `ZodError` → 400, erro inesperado → 500 genérico
- [x] `src/app.ts` (helmet, cors, rate-limit, `x-request-id`, error/notFound handlers) e `src/server.ts` em `0.0.0.0`
- [x] `GET /health` respondendo `200` com `{"data":{"status":"ok"}}`
- [x] `schema.prisma` completo e migration `20261105234218_init` aplicada (7 tabelas em snake_case)
- [x] ESLint 10 + typescript-eslint (`eslint.config.mjs`, regras `recommended`)
- [x] Estrutura de pastas `src/modules/{users,tasks,sessions,settings}` (vazias) e `src/shared/{middlewares,errors,utils}`; `src/modules/auth/` removida (não existe por decisão)

**Adiado:** teste automatizado de `/health` (via `app.inject`) — exige Vitest, previsto na Fase 6.

**Próxima etapa:** Fase 2 — Better Auth em `src/shared/utils/auth.ts`, montagem de `/api/auth/*`, `auth.middleware.ts` e `GET /users/me`.

**Lembrete de Prisma 7:** `prisma migrate dev` **não** regenera o client. Depois de toda migration, rodar `pnpm db:generate` (o client fica em `src/generated/`, ignorado no git).

**Pegadinha de ambiente:** se o Prisma falhar com `P1001: Can't reach database server`, o container pode ter sido reutilizado sem o mapeamento de porta — rodar `docker compose up -d --force-recreate`.

---

## Regras para o Claude

1. Nunca escrever código sem o dev mandar
2. Nunca sair da stack ou estrutura acima sem avisar e pedir aprovação
3. Guiar didaticamente — explicar o porquê de cada decisão
4. Avisar antes se uma etapa tiver pré-requisito (ex: "você precisa ter o Docker instalado")
5. Não inventar endpoints, campos ou comportamentos não documentados aqui
