# CLAUDE.md — routines-api

Guia de padrões e decisões do projeto. Seguir estritamente — não inventar nada fora daqui sem avisar o dev.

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
| Auth | JWT — access token em memória, refresh token em cookie httpOnly |
| Hash | bcrypt (saltRounds = 12) |
| Package manager | pnpm |
| Testes | ❌ fora do escopo atual |

---

## Estrutura de pastas

```
src/
├── modules/
│   ├── auth/
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── auth.repository.ts
│   │   ├── auth.routes.ts
│   │   └── auth.schema.ts
│   ├── users/
│   ├── tasks/
│   ├── sessions/
│   └── settings/
├── shared/
│   ├── middlewares/
│   │   ├── auth.middleware.ts
│   │   └── rateLimiter.middleware.ts
│   ├── errors/
│   │   ├── AppError.ts
│   │   └── errorHandler.ts
│   └── utils/
│       ├── hash.ts
│       └── jwt.ts
├── config/
│   ├── env.ts          ← valida todas as env vars ao iniciar (Zod)
│   ├── database.ts
│   └── cors.ts
└── server.ts
prisma/
├── schema.prisma
└── migrations/
```

---

## Camadas — responsabilidades

| Camada | Faz | Nunca faz |
|---|---|---|
| Controller | Recebe request → chama service → retorna response | Lógica de negócio |
| Service | Toda lógica de negócio e regras | Acessar Prisma diretamente |
| Repository | Única camada que usa Prisma | Lógica de negócio |
| Schema (Zod) | Define e valida formato dos inputs | Ser chamado dentro do service |
| Middleware | Auth, validação, rate-limit | Conter lógica de domínio |

---

## Entidades (Prisma)

```
User          → id (UUID), email, passwordHash, createdAt, updatedAt
Task          → id, userId, title, pomodorosNeeded, pomodorosCompleted, timeSpentMinutes, completed, createdAt, updatedAt
Session       → id, userId, type (focus/shortBreak/longBreak), durationMinutes, completedAt, taskId?
TimerSettings → id, userId (1-to-1), focusDuration, shortBreakDuration, longBreakDuration
RefreshToken  → id, userId, token (hash), expiresAt, createdAt
```

Todos os IDs são UUID. Datas em UTC. Cascade delete em todas as relações com User.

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

## Autenticação

- Access token: JWT, expira em 15min, fica em memória no frontend
- Refresh token: JWT, expira em 7 dias, cookie httpOnly + secure + sameSite=strict
- Dois secrets separados: `JWT_ACCESS_SECRET` e `JWT_REFRESH_SECRET`
- Rota protegida usa middleware `auth.middleware.ts` que valida o access token

---

## Endpoints planejados

```
POST   /auth/register
POST   /auth/login
POST   /auth/refresh
POST   /auth/logout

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
- `@fastify/rate-limit` (geral + mais restrito em /auth)
- CORS configurado para aceitar apenas a origem do frontend
- Nunca logar senha, token ou dado sensível
- Variáveis de ambiente validadas com Zod no `config/env.ts` — app não sobe se faltar alguma

---

## Docker

- `docker-compose.yml` → ambiente de desenvolvimento (PostgreSQL 16 + volume persistente)
- `docker-compose.prod.yml` → produção (a definir na Fase 4)
- `Dockerfile` → multi-stage build (a definir na Fase 4)
- Banco de dados SOMENTE via Docker — não instalar PostgreSQL localmente

---

## Roadmap

- **Fase 1** ✅ em andamento — Fundação: TypeScript + Fastify + Docker + Prisma + Auth
- **Fase 2** — Tasks + Integração Frontend
- **Fase 3** — Sessions + Stats
- **Fase 4** — Settings + Swagger + Docker prod
- **Fase 5** — Deploy (Railway ou Render)

---

## ⏸️ Checkpoint — onde paramos

**Fase 1 — etapas concluídas:**
- [x] Dependências instaladas (`pnpm add ...`)
- [x] `tsconfig.json` criado
- [x] Scripts do `package.json` configurados (`dev`, `build`, `start`, `db:migrate`, `db:generate`, `db:studio`)
- [ ] Estrutura de pastas criada (`src/modules/`, `src/shared/`, `src/config/`)

**Próxima etapa:** Criar a estrutura de pastas com o comando `mkdir -p ...`, depois seguir para:
1. `docker-compose.yml` (sobe o PostgreSQL)
2. `.env` + `.env.example`
3. `src/config/env.ts` (valida env vars com Zod)
4. `src/config/database.ts` (conexão Prisma)
5. `prisma/schema.prisma` (modelos do banco)
6. `pnpm db:migrate` (cria as tabelas)
7. `src/server.ts` (Fastify base)
8. Módulo de Auth completo

---

## Regras para o Claude

1. Nunca escrever código sem o dev mandar
2. Nunca sair da stack ou estrutura acima sem avisar e pedir aprovação
3. Guiar didaticamente — explicar o porquê de cada decisão
4. Avisar antes se uma etapa tiver pré-requisito (ex: "você precisa ter o Docker instalado")
5. Não inventar endpoints, campos ou comportamentos não documentados aqui
