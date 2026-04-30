# 🏗️ Plano de Arquitetura Backend — Routines

---

## 📌 Repositório Separado ou Junto?

**✅ Cria um repositório separado: `routines-api`**

| Motivo | Detalhe |
|---|---|
| **Conflito de stack** | Frontend é Next.js com `pnpm`, deploy automático na Vercel — misturar Node.js/Express nele quebra scripts e dependências |
| **Deploys independentes** | Frontend continua na Vercel sem mudança, backend vai para Railway/Render/VPS |
| **Histórico limpo** | Commit de feature de auth não aparece misturado com commit de componente React |
| **Profissionalismo** | É exatamente o que você encontra no mercado — repositórios por serviço |

```
paulolobo7/routines      → frontend (já existe ✅)
paulolobo7/routines-api  → backend   (criar     🆕)
```

---

## 1. 🔍 Entendimento do Projeto

### O que o projeto faz
O **Routines** é um app de produtividade com:

- **⏱ Timer Pomodoro** — sessões de foco (25min), pausa curta (5min), pausa longa (15min) com transição automática e progresso visual circular
- **📋 Gerenciamento de Tarefas** — CRUD completo, cada tarefa rastreia pomodoros necessários, completados e tempo total investido
- **📊 Estatísticas** — tempo focado hoje, streak de dias, média diária e gráfico dos últimos 7 dias
- **⚙️ Configurações** — durações customizáveis por modo
- **Extras** — dark mode, atalhos de teclado, notificações push/sonoras, layout responsivo com bottom nav no mobile

### Estado atual: 100% frontend, zero backend
Todos os dados vivem no `localStorage` via o hook customizado `useStorage`, usando chaves:
```
routines:tasks        → lista de tarefas
routines:sessions     → histórico de sessões
routines:settings     → configurações do timer
routines:activeTask   → tarefa vinculada ao timer atual
```

### Peças de backend completamente ausentes

- **Sem autenticação** — não existe conceito de usuário
- **Sem persistência real** — limpar o browser apaga tudo
- **Sem sincronização** — desktop e celular são universos isolados
- **Sem API** — o frontend não consome nenhum endpoint
- **Sem validação server-side** — toda lógica está no cliente
- **Sem banco de dados** — impossível análise histórica ou backup

### Entidades já identificadas no código
Extraídas diretamente de `src/types/index.ts`:
```
Task     → id, title, pomodorosNeeded, pomodorosCompleted,
           timeSpentMinutes, completed, createdAt

Session  → id, type (focus/shortBreak/longBreak),
           durationMinutes, completedAt, taskId?

TimerSettings → focusDuration, shortBreakDuration, longBreakDuration
```

### Como o frontend vai interagir com o backend

- Os hooks `useStats`, `useActiveTask` e `useSettings` serão refatorados para chamar a API via `fetch`/`axios` em vez de ler o `localStorage`
- **Access Token JWT** ficará em memória no frontend (estado React)
- **Refresh Token** ficará em cookie `httpOnly` — inacessível via JavaScript
- Toda a lógica de cálculo de estatísticas de `useStats.ts` (streak, médias, gráfico 7 dias) migra para o backend — o frontend só recebe os dados já calculados

---

## 2. 🏛️ Arquitetura do Backend

### Tipo: Monolito Modular
Escolha certa para o escopo atual — simples de desenvolver e fazer deploy, mas com módulos bem separados que permitem extração futura se necessário.

### Framework: **Fastify**

- 2-3x mais rápido que Express em benchmarks
- Suporte nativo a TypeScript
- Sistema de plugins robusto (`@fastify/helmet`, `@fastify/rate-limit`, `@fastify/swagger`, `@fastify/cookie`)
- Alternativa válida: **Express** (mais familiar, igualmente funcional para este projeto)

### Estrutura de Pastas

```
routines-api/
│
├── src/
│   ├── modules/
│   │   ├── auth/
│   │   │   ├── auth.controller.ts    ← recebe request, devolve response
│   │   │   ├── auth.service.ts       ← lógica de negócio
│   │   │   ├── auth.repository.ts    ← única camada que usa o Prisma
│   │   │   ├── auth.routes.ts        ← define rotas e seus middlewares
│   │   │   └── auth.schema.ts        ← schemas Zod de validação
│   │   ├── users/
│   │   │   └── (mesma estrutura)
│   │   ├── tasks/
│   │   │   └── (mesma estrutura)
│   │   ├── sessions/
│   │   │   └── (mesma estrutura)
│   │   └── settings/
│   │       └── (mesma estrutura)
│   │
│   ├── shared/
│   │   ├── middlewares/
│   │   │   ├── auth.middleware.ts       ← verifica e decodifica JWT
│   │   │   ├── validate.middleware.ts   ← aplica schemas Zod genericamente
│   │   │   └── rateLimiter.middleware.ts
│   │   ├── errors/
│   │   │   ├── AppError.ts              ← classe base de erros
│   │   │   └── errorHandler.ts          ← handler global centralizado
│   │   └── utils/
│   │       ├── hash.ts                  ← helpers bcrypt
│   │       └── jwt.ts                   ← helpers sign/verify
│   │
│   ├── config/
│   │   ├── env.ts          ← valida variáveis de ambiente com Zod ao iniciar
│   │   ├── database.ts     ← instância singleton do PrismaClient
│   │   └── cors.ts
│   │
│   └── server.ts           ← entry point: registra plugins, rotas, sobe servidor
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── .env                    ← nunca commitado
├── .env.example            ← sempre commitado, serve de documentação
├── docker-compose.yml      ← desenvolvimento
├── docker-compose.prod.yml ← produção
├── Dockerfile
└── package.json
```

### Separação de Camadas

| Camada | Responsabilidade | O que NUNCA deve fazer |
|---|---|---|
| **Controller** | Receber request → chamar service → retornar response | Ter lógica de negócio |
| **Service** | Toda a lógica de negócio e regras | Acessar o banco diretamente |
| **Repository** | Única camada que usa Prisma e faz queries | Ter lógica de negócio |
| **Schema (Zod)** | Definir e validar formato dos inputs | Ser chamado dentro do service |
| **Middleware** | Auth, validação e rate-limit transversais | Conter lógica de domínio |

### Como o Prisma será usado

- **Instância singleton** em `config/database.ts` — evita múltiplas conexões com hot-reload em dev
- Todas as queries **encapsuladas nos repositories** — se precisar trocar o ORM, só essa camada muda
- **Migrations versionadas** em `prisma/migrations/` — rastreáveis via git
- `prisma generate` incluído no script de build
- `prisma studio` disponível em desenvolvimento para inspecionar dados

---

## 3. 🔐 Sistema de Autenticação

### Fluxo de Registro

1. Frontend envia `POST /auth/register` com `{ name, email, password, confirmPassword }`
2. Middleware Zod valida os campos (detalhes abaixo)
3. Service verifica se o email já existe no banco
4. Se existe → `409 Conflict`
5. `bcrypt.hash(password, 12)` gera o hash
6. Cria usuário no banco
7. Cria `TimerSettings` padrão (25/5/15) automaticamente para o usuário
8. Gera Access Token + Refresh Token
9. Refresh Token salvo no banco, enviado como cookie `httpOnly`
10. Access Token retornado no body

### Fluxo de Login

1. Frontend envia `POST /auth/login` com `{ email, password }`
2. Middleware Zod valida os campos
3. Service busca usuário pelo email
4. **Se não existe** → `401` com mensagem **genérica** — nunca revelar se o email existe
5. `bcrypt.compare(password, hash)` — se não bate → mesmo `401` genérico
6. Gera Access Token (**15 min**) e Refresh Token (**7 dias**)
7. Refresh Token salvo na tabela `RefreshToken`
8. Refresh Token no cookie `httpOnly; Secure; SameSite=Strict`
9. Access Token no body da response

### Fluxo de Refresh Token

1. Access Token expira → frontend detecta `401` na próxima request
2. Faz `POST /auth/refresh` — sem body, o cookie é enviado automaticamente pelo browser
3. Servidor lê cookie, verifica assinatura com `JWT_REFRESH_SECRET`
4. Busca token no banco — checa se não está revogado e não expirou
5. Gera novo Access Token → retorna no body
6. Frontend atualiza o token em memória e refaz a request original

### Fluxo de Logout

1. `POST /auth/logout`
2. Marca Refresh Token atual como `revoked = true` no banco
3. Limpa o cookie no browser
4. Frontend descarta Access Token da memória

### Validações Zod

**Registro:**
- `name` — string, 2–100 caracteres
- `email` — formato válido, transformado para lowercase
- `password` — mínimo 8 chars, pelo menos 1 letra e 1 número
- `confirmPassword` — idêntico ao `password` (validação cruzada com `.refine()`)

**Login:**
- `email` — formato válido
- `password` — string não vazia (sem regras de complexidade aqui — é autenticação, não criação)

### Estratégia de Senha e Token

- **bcrypt** com `saltRounds = 12` — balanço ideal entre segurança (~250ms/hash) e performance
- **Duas chaves JWT separadas** no `.env`: `JWT_ACCESS_SECRET` e `JWT_REFRESH_SECRET`
- Payload do Access Token: `{ sub: userId, email, iat, exp }` — sem dados sensíveis
- Ao trocar senha → todos os Refresh Tokens do usuário são revogados — força re-login em todos os dispositivos
- Campo `passwordHash` **nunca** retornado em nenhuma response da API

---

## 4. 🗄️ Design do Banco de Dados

### Entidades e Campos Principais

**User**
- `id` (UUID), `name`, `email` (único), `passwordHash`, `createdAt`, `updatedAt`

**Task**
- `id` (UUID), `userId` (FK), `title`, `pomodorosNeeded`, `pomodorosCompleted`, `timeSpentMinutes`, `completed`, `createdAt`, `updatedAt`

**Session**
- `id` (UUID), `userId` (FK), `taskId` (FK, opcional), `type` (enum: `FOCUS`, `SHORT_BREAK`, `LONG_BREAK`), `durationMinutes`, `completedAt`

**TimerSettings**
- `id` (UUID), `userId` (FK, único — relação 1:1), `focusDuration` (default 25), `shortBreakDuration` (default 5), `longBreakDuration` (default 15), `updatedAt`

**RefreshToken**
- `id` (UUID), `userId` (FK), `token` (hash do token), `expiresAt`, `revoked` (boolean), `createdAt`

### Mapa de Relacionamentos

```
User ──────< Task            (1 → N)
User ──────< Session         (1 → N)
User ──────1 TimerSettings   (1 → 1)
User ──────< RefreshToken    (1 → N)
Task ──────< Session         (1 → N, opcional)
```

### Índices de Performance Necessários

- `Session (userId, completedAt)` — composto — queries de stats filtram por usuário + período
- `Session (userId, type)` — composto — filtragem por tipo de sessão
- `Task (userId, completed)` — composto — listagem de tarefas ativas vs. concluídas
- `RefreshToken (userId, revoked)` — busca de tokens válidos por usuário

### Considerações Importantes

- **Cascade delete** em todas as relações a partir de `User` — deletar conta remove todos os dados
- `TimerSettings` criado automaticamente no registro via `upsert`
- **UUIDs** em vez de IDs sequenciais — evita enumeração de recursos (`/tasks/1`, `/tasks/2`...)
- `type` de Session como **enum nativo do PostgreSQL** via Prisma

---

## 5. 🌐 Design da API

### Estilo: REST
GraphQL seria overkill aqui. REST com recursos bem definidos é suficiente, mais simples de implementar, debugar e documentar.

### Endpoints

**Auth — rotas públicas**
```
POST  /auth/register    → criar conta
POST  /auth/login       → autenticar, obter tokens
POST  /auth/logout      → revogar refresh token
POST  /auth/refresh     → renovar access token via cookie
```

**Users — protegidas**
```
GET    /users/me        → perfil do usuário logado
PATCH  /users/me        → atualizar nome ou email
DELETE /users/me        → deletar conta e todos os dados
```

**Tasks — protegidas**
```
GET    /tasks           → listar tarefas (?completed=false&page=1&limit=20)
POST   /tasks           → criar tarefa
GET    /tasks/:id       → detalhes de uma tarefa
PATCH  /tasks/:id       → atualizar tarefa (parcial)
DELETE /tasks/:id       → deletar tarefa
```

**Sessions — protegidas**
```
POST  /sessions         → registrar sessão completada
GET   /sessions         → listar sessões (?from=&to=&type=&taskId=)
GET   /sessions/stats   → retornar StatsData calculado no backend
```

**Settings — protegidas**
```
GET  /settings          → buscar configurações do timer
PUT  /settings          → criar ou atualizar (upsert)
```

### Padrão de Response

**Sucesso com dado único:**
```json
{
  "data": { "id": "uuid", "title": "Estudar TypeScript", "completed": false },
  "message": "Tarefa criada com sucesso"
}
```

**Sucesso com lista:**
```json
{
  "data": [ "..." ],
  "meta": { "total": 42, "page": 1, "perPage": 20, "totalPages": 3 }
}
```

**Erro de validação (400):**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados inválidos",
    "details": [
      { "field": "email", "message": "Email inválido" },
      { "field": "password", "message": "Mínimo 8 caracteres" }
    ]
  }
}
```

**Erro de auth (401) / Não encontrado (404) / Interno (500):**
```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Credenciais inválidas"
  }
}
```

### Estratégia de Error Handling

- Classe `AppError` com `statusCode`, `code` (enum string) e `message`
- **Handler global centralizado** captura todos os erros e formata a response de forma consistente
- Erros do Prisma mapeados para HTTP legível:
  - `P2002` unique constraint → `409 Conflict`
  - `P2025` record not found → `404 Not Found`
- Erros inesperados **logados no servidor** (com `pino`), retornados como `500` genérico — stack trace nunca vaza para o cliente em produção

---

## 6. ✅ Camada de Validação (Zod)

### Onde a validação acontece
**Exclusivamente no middleware**, antes do controller ser chamado. O controller recebe dados já validados e tipados — nunca verifica campos manualmente. O service confia nos dados que chegam.

### Estrutura dos Schemas
Cada módulo tem seu `*.schema.ts` com schemas por operação:

- `taskBaseSchema` — define todos os campos possíveis
- `createTaskSchema` — igual ao base (campos obrigatórios)
- `updateTaskSchema` — versão `.partial()` do base (todos opcionais)
- `taskParamsSchema` — valida que `id` em params é UUID válido
- `taskQuerySchema` — valida query params (`completed`, `page`, `limit`)

### Middleware de Validação Genérico

- Um único `validate(schema, target)` onde `target` é `body`, `params` ou `query`
- Elimina duplicação — não repete lógica de validação em cada rota
- Em erro → interrompe a cadeia e retorna `400` com detalhes por campo

### Validação de Variáveis de Ambiente

- `config/env.ts` valida todas as vars obrigatórias **ao iniciar o servidor**
- Se qualquer var faltando ou incorreta → **servidor não sobe** e informa qual está errada
- Previne o servidor subir em estado inválido e gerar erros obscuros em runtime

### Reúso

- Schemas base definidos uma vez, compostos via `.partial()`, `.pick()`, `.omit()`
- Tipos TypeScript **inferidos diretamente dos schemas Zod** (`z.infer<typeof schema>`) — zero duplicação entre schema e tipo TypeScript

---

## 7. 🐳 Configuração Docker

### `docker-compose.yml` — Desenvolvimento

- **Serviço `api`:**
  - Volume do código montado (hot-reload com `tsx watch`)
  - Porta `3333` exposta pro host
  - Depende do serviço `db` estar saudável (`healthcheck`)
  - Roda `prisma migrate dev` automaticamente ao iniciar
- **Serviço `db`:**
  - PostgreSQL 16 Alpine
  - Porta `5432` exposta pro host — permite Prisma Studio localmente
  - Volume nomeado `postgres_data` — dados persistem entre `docker-compose down/up`
- Rede interna compartilhada — `api` conecta ao `db` pelo hostname `db`

### `docker-compose.prod.yml` — Produção

- Serviço `api`: build via `Dockerfile`, sem volumes de código, sem hot-reload
- Serviço `db`: **sem porta exposta** — banco inacessível de fora da rede Docker
- Restart policy `always` em ambos

### `Dockerfile` — Build Multi-Stage

- **Stage 1 (builder):** instala deps, compila TypeScript, gera Prisma Client
- **Stage 2 (runner):** imagem Alpine limpa, copia só os artefatos buildados — imagem final ~150MB vs ~600MB sem multi-stage
- Roda como **usuário não-root** por segurança

### Variáveis de Ambiente

**`.env`** — nunca commitado, no `.gitignore`
```
DATABASE_URL=postgresql://routines:senha@db:5432/routines_db
JWT_ACCESS_SECRET=valor-aleatorio-forte-minimo-32-chars
JWT_REFRESH_SECRET=outro-valor-diferente-minimo-32-chars
PORT=3333
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000
BCRYPT_SALT_ROUNDS=12
ACCESS_TOKEN_EXPIRY=15m
REFRESH_TOKEN_EXPIRY=7d
```

**`.env.example`** — sempre commitado, serve de documentação para o time:
```
DATABASE_URL=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
PORT=
NODE_ENV=
CORS_ORIGIN=
BCRYPT_SALT_ROUNDS=
ACCESS_TOKEN_EXPIRY=
REFRESH_TOKEN_EXPIRY=
```

---

## 8. 🔒 Considerações de Segurança

### Armazenamento de Senhas

- `bcrypt` com `saltRounds = 12` — sem discussão
- Nunca logar senhas ou hashes em nenhuma circunstância
- Campo `passwordHash` nunca incluído em nenhuma response

### Validação de Input

- Zod no middleware valida **todos** os inputs antes de chegar ao banco
- Prisma usa queries parametrizadas por padrão — **zero risco de SQL Injection**
- Nunca confiar no `userId` vindo do body — sempre pegar do JWT decodificado pelo middleware

### Rate Limiting

- **Rotas de auth** — limite agressivo: `5 tentativas por IP a cada 15 minutos`
- **Rotas gerais** — limite padrão: `100 requests por minuto por usuário autenticado`
- Implementado via `@fastify/rate-limit` (ou `express-rate-limit` para Express)

### CORS

- `CORS_ORIGIN` no `.env` com o domínio exato do frontend
- Em produção, **nunca** usar `*`
- Headers permitidos: `Content-Type`, `Authorization`
- Credentials: `true` (necessário para os cookies de Refresh Token funcionarem)

### Headers de Segurança

**`@fastify/helmet`** configura automaticamente:
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Strict-Transport-Security`
- `Content-Security-Policy`

### Proteções Adicionais

- Refresh Token em cookie `httpOnly; Secure; SameSite=Strict` — inacessível via JavaScript, protege contra XSS e CSRF simultaneamente
- IDs como UUID — sem enumeração de recursos
- Mensagens de erro de auth **sempre genéricas** — nunca revelar se email existe
- Ao trocar senha → invalidar todos os Refresh Tokens ativos do usuário

---

## 9. 🗺️ Roadmap de Desenvolvimento

### 🏁 Fase 1 — Fundação (Semana 1)

- [ ] Criar `routines-api`, configurar TypeScript + Fastify + ESLint + Prettier
- [ ] Configurar Docker Compose com PostgreSQL
- [ ] Configurar Prisma com schema inicial (User, Task), rodar primeira migration
- [ ] Configurar validação de `.env` com Zod em `config/env.ts`
- [ ] Implementar `POST /auth/register` e `POST /auth/login` com bcrypt + JWT
- [ ] Implementar middleware de autenticação (verificação de JWT)

### 🔐 Fase 2 — Tasks + Integração Frontend (Semana 2)

- [ ] CRUD completo de Tasks com validação Zod
- [ ] Error handler global com todos os erros do Prisma mapeados
- [ ] Rate limiting nas rotas de auth
- [ ] CORS e Helmet configurados
- [ ] **Integrar com o frontend** — substituir `useStorage` de tasks por chamadas à API
- [ ] Testar o ciclo completo: login → criar task → editar → deletar

### 📊 Fase 3 — Sessions + Stats (Semana 3)

- [ ] Migration adicionando entidades `Session` e índices de performance
- [ ] `POST /sessions` — registrar sessão completada
- [ ] `GET /sessions/stats` — calcular e retornar StatsData no backend (migrar lógica de `useStats.ts`)
- [ ] Integrar estatísticas no frontend
- [ ] `POST /auth/refresh` e `POST /auth/logout`

### ⚙️ Fase 4 — Settings + Polish (Semana 4)

- [ ] `TimerSettings` com `upsert` (`GET /settings`, `PUT /settings`)
- [ ] Documentação automática da API com `@fastify/swagger`
- [ ] Logs estruturados com `pino`
- [ ] Dockerfile multi-stage pronto para produção
- [ ] Testes de integração nas rotas críticas (auth + tasks)

### 🚀 Fase 5 — Deploy

- [ ] Subir backend no Railway ou Render
- [ ] Configurar variáveis de ambiente de produção
- [ ] Apontar frontend para URL da API em produção
- [ ] Monitorar logs na primeira semana em produção

---

## 10. 💡 Sugestões e Melhorias

### Ferramentas Adicionais Recomendadas

| Ferramenta | Uso | Prioridade |
|---|---|---|
| **Fastify** | Framework HTTP | Alta — substitui Express |
| **pino** | Logging estruturado | Alta — integrado ao Fastify |
| **@fastify/helmet** | Headers de segurança | Alta |
| **@fastify/rate-limit** | Rate limiting | Alta (auth especialmente) |
| **@fastify/swagger** | Documentação automática da API | Média |
| **@fastify/cookie** | Manipulação de cookies (Refresh Token) | Alta |
| **vitest** | Testes unitários | Média |
| **supertest** | Testes de integração HTTP | Média |
| **Redis** | Cache de stats + storage de Refresh Tokens | Baixa (fase futura) |

### Performance

- **Índices compostos** no banco para as queries de estatísticas — são as mais pesadas (varrem histórico de sessões por usuário + período)
- `GET /sessions/stats` pode ser **cacheado por 5 minutos** por usuário — estatísticas não precisam ser calculadas em tempo real a cada request
- Se o volume crescer: **Redis** para cache de stats e para armazenar Refresh Tokens (mais adequado que banco relacional para dados temporários com TTL)

### Escalabilidade Futura

- Arquitetura stateless com JWT permite **múltiplas instâncias** do servidor sem compartilhar estado de sessão
- Estrutura modular permite **extrair módulos** (ex: `sessions`) para microsserviços se o volume justificar
- UUIDs facilitam **sharding** futuro do banco
- Se quiser adicionar **compartilhamento de rotinas** ou **times**, a estrutura suporta adicionar entidades `Workspace` e `WorkspaceMember` sem quebrar o que existe

---

> **Resumo executivo:** O Routines é um frontend maduro e bem estruturado que precisa de um backend do zero. A prioridade é **autenticação + tasks** (substitui o `localStorage` imediatamente e entrega valor real ao usuário), seguido de **sessions e stats no servidor**. Stack: **Fastify + Prisma + PostgreSQL + Zod + Docker**, em repositório separado `routines-api`. Estimativa realista para MVP funcional: **2 a 3 semanas** de desenvolvimento solo consistente.
