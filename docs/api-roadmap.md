# Roadmap e Checklists de Desenvolvimento: Routines API

Este documento estabelece o roadmap estratégico passo a passo para a construção, consolidação e finalização do **routines-api** (Back-end) integrado ao **routines** (Front-end). Como Tech Lead, dividi o plano em etapas incrementais e checklists acionáveis de acordo com as decisões arquiteturais canônicas do projeto.

---

## 📅 Visão Geral do Roadmap

```text
Fase 1: Fundação ─────> Fase 2: Autenticação ─────> Fase 3: Piloto de Tasks ─────> Fase 4: Sessions & Stats ─────> Fase 5: Settings & Deploy
(Config & Prisma)         (Better Auth Cookies)         (Sincronização)               (Métricas no Back-end)       (Swagger & Produção)
```

---

## 📊 Status Atual do Projeto (Auditado em 09/11/2026)

| Fase | Título | Status | Progresso |
| :--- | :--- | :--- | :--- |
| **Fase 1** | Configuração Inicial & Fundação | ✅ Concluída (código) | 100% (API sobe e responde em `GET /health`; banco migrado com 7 tabelas; `database.ts`, `cors.ts`, `AppError`/`errorHandler` e ESLint prontos; único adiado: teste automatizado de `/health`, que depende de Vitest — Fase 6) |
| **Fase 2** | Autenticação Segura (Better Auth) | ⚪ Não iniciada | 0% (schema e migration prontos; falta todo o código) |
| **Fase 3** | Piloto de Tarefas (CRUD & Sync) | ⚪ Não iniciada | 0% |
| **Fase 4** | Registro de Sessões & Stats | ⚪ Não iniciada | 0% |
| **Fase 5** | Configurações do Temporizador | ⚪ Não iniciada | 0% |
| **Fase 6** | Documentação, Testes & Deploy | ⚪ Não iniciada | 0% |

> **Nota de progresso (30/09/2026):** o `schema.prisma` contém a modelagem completa de **todos** os models (Better Auth + domínio), corrigida e validada. Isso adianta os itens de modelagem das Fases 2 a 5 (marcados abaixo), mas as camadas de código (service/repository/controller) de cada fase continuam pendentes.

> **Nota de progresso (09/11/2026):** fechada a Fase 1 em código: `src/config/database.ts` (PrismaClient + `@prisma/adapter-pg`), `src/config/cors.ts` (extraído do `app.ts`), `src/shared/errors/{AppError,errorHandler}.ts` (formato `{ error: { code, message, details?, requestId } }`) e ESLint 10 com scripts `lint`/`typecheck`. A pasta `src/modules/auth/` foi removida (o Better Auth gera as próprias rotas). Lembrete: no Prisma 7, `migrate dev` não regenera o client — rodar `pnpm db:generate`.

> **Nota de progresso (05/11/2026):** a migration foi recriada e aplicada (`20261105234218_init`) — as 7 tabelas existem no Postgres local em snake_case. A migration anterior (`20260928181927_0_init`) foi descartada: ela havia sido aplicada em 28/09, **antes** das correções de schema de 30/09, e criava tabelas em PascalCase com os typos `acessToken` e `indentifier`, sem as tabelas de domínio. Detalhes em `api-session-log.md`.

---

## 🛠️ Checklists Acionáveis por Fase

### Fase 1: Configuração Inicial & Fundação (Banco de Dados & Prisma)
O objetivo desta fase é estabelecer o esqueleto da aplicação Fastify estruturado em camadas e conectá-lo a um banco de dados PostgreSQL.

- [x] **Configuração do Ambiente Local** *(Configurado via Docker Compose)*
  - [x] Configurar o PostgreSQL 16 (Configurado e ativo via Docker Compose na porta 5432, conforme `api-docker-setup.md`).
  - [x] Criar a role `routines` e a base de dados `routines`.
  - [x] Validar acesso local via CLI (`psql` via container) ou ferramenta visual.
- [x] **Variáveis de Ambiente & Configurações**
  - [x] Criar o arquivo `.env` na raiz do projeto com as credenciais do banco e secrets necessários.
  - [x] Criar o `.env.example` com placeholders claros de todas as variáveis. *(Reescrito em 05/11/2026 — removidas as chaves JWT do plano legado, adicionados `PORT`, `CLIENT_ORIGIN` e o bloco `POSTGRES_*`; também retirado do `.gitignore` para passar a ser versionado)*
  - [x] Implementar o validador de ambiente baseado em Zod em `src/config/env.ts`. Garantir que a API interrompa a inicialização caso alguma variável crítica falte.
- [x] **Definição da Infraestrutura do Prisma**
  - [x] Configurar o arquivo `prisma.config.ts` para carregar o schema local.
  - [x] Definir o `schema.prisma` básico contendo o datasource PostgreSQL e os geradores de client correspondentes.
- [x] **Servidor Fastify Base**
  - [x] Implementar `src/app.ts` registrando os plugins iniciais essenciais:
    - [x] `@fastify/cors` (restrito à origem exata do front-end com `credentials: true`).
    - [x] `@fastify/helmet` para reforçar cabeçalhos HTTP de segurança.
    - [x] `@fastify/rate-limit` para proteção contra força bruta (limite padrão: 100 requisições/minuto).
  - [x] Criar o endpoint público e leve de verificação de integridade `GET /health`.
  - [x] Estruturar o ponto de entrada principal em `src/server.ts` para ouvir a porta correta em `0.0.0.0` (essencial para compatibilidade de rede).

---

### Fase 2: Autenticação Segura (Better Auth)
Esta fase substitui o plano legado de geração manual de JWTs complexos por uma integração profissional com o **Better Auth**, garantindo controle de sessão via cookies `HttpOnly` com proteção máxima.

- [x] **Configuração do Schema do Better Auth** *(modelagem concluída em 30/09/2026 — corrigidos typos `acessToken`→`accessToken` e `indentifier`→`identifier`, campo `expiresAt` unificado em `Account` (antes eram dois campos separados), e adicionado `@@map` em todos os models para snake_case no Postgres)*
  - [x] Adicionar os modelos canônicos do Better Auth no `schema.prisma`:
    - [x] `User` (User UUID primário)
    - [x] `Session` (Sessão com token e tempo de expiração)
    - [x] `Account` (Credenciais, hash de senha e vinculações)
    - [x] `Verification` (Armazenamento temporário de verificação de e-mail/recuperação)
  - [x] Gerar os clients e aplicar a primeira migração no PostgreSQL: `pnpm db:migrate`. *(05/11/2026 — migration `20261105234218_init` aplicada; Prisma Client gerado em `src/generated/prisma`)*
- [ ] **Inicialização do Better Auth no Back-end**
  - [ ] Criar o serviço de inicialização em `src/shared/utils/auth.ts` configurando o adapter do Prisma.
  - [ ] Configurar chaves cruciais: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e `trustedOrigins`.
  - [ ] Montar e registrar as rotas do Better Auth sob o prefixo `/api/auth/*` exposto pelo Fastify.
- [ ] **Segurança de Sessão**
  - [ ] Configurar cookies seguros para o ambiente (Strict SameSite, secure flags).
  - [ ] Criar o middleware `auth.middleware.ts` em `src/shared/middlewares/` para interceptar rotas de domínio e extrair a sessão válida via `auth.api.getSession(request)`.
- [ ] **Integração Básica com o Front-end**
  - [ ] Instalar o cliente correspondente do Better Auth no projeto Next.js.
  - [ ] Construir as interfaces e fluxos de tela essenciais: Cadastro (`/register`), Login (`/login`) e botão de Logout.
  - [ ] Validar a transmissão automática dos cookies `HttpOnly` nas requisições através do parâmetro `credentials: 'include'`.

---

### Fase 3: Gerenciamento e Sincronização de Tarefas (Piloto de Integração)
O objetivo desta fase é validar o fluxo completo entre o front-end Next.js e o back-end em uma rota de domínio autenticada.

- [x] **Modelagem da Entidade Task** *(concluída em 30/09/2026 — corrigido typo `timeSpentMinuted`→`timeSpentMinutes` e adicionado `@default(1)` em `pomodorosNeeded`)*
  - [x] Declarar o modelo `Task` no `schema.prisma` com relação `1-to-N` com o usuário, IDs baseados em UUID e campos de auditoria (`createdAt`, `updatedAt`).
  - [x] Configurar regras de Cascade Delete para eliminar tarefas do usuário se a conta correspondente for apagada.
  - [x] Gerar o client atualizado com `pnpm db:generate`. *(05/11/2026 — gerado junto da migration `init`)*
- [ ] **Desenvolvimento das Camadas de Domínio (Task)**
  - [ ] Criar `tasks.schema.ts` contendo as regras de validação Zod para payload de criação e atualização de tarefas.
  - [ ] Criar `tasks.repository.ts` contendo as chamadas SQL abstratas via Prisma Client.
  - [ ] Criar `tasks.service.ts` implementando as validações de regra de negócio (garantir que um usuário só manipule suas próprias tarefas).
  - [ ] Criar `tasks.controller.ts` mapeando os inputs HTTP, chamando o serviço e devolvendo a resposta sob o wrapper `{ data: ... }`.
  - [ ] Registrar as rotas autenticadas sob o prefixo `/tasks`:
    - [ ] `GET /tasks` -> Lista as tarefas do usuário autenticado.
    - [ ] `POST /tasks` -> Cria uma nova tarefa associando-a ao ID do usuário da sessão.
    - [ ] `PUT /tasks/:id` -> Atualiza dados e status de conclusão de uma tarefa.
    - [ ] `DELETE /tasks/:id` -> Remove a tarefa fisicamente.
- [ ] **Migração e Integração do Front-end (Next.js)**
  - [ ] Criar um cliente HTTP tipado nativo que respeite as respostas e regras de cookies.
  - [ ] Substituir o hook `useStorage` na renderização das tarefas por uma integração real com a API.
  - [ ] Desenvolver a tela ou modal de **Importação Opcional de Dados**. Permitir que o usuário carregue dados antigos do `localStorage` de tarefas para o banco de dados de maneira idempotente.
  - [ ] Adicionar tratamento de estados pendentes e falhas de rede na UI (esqueletos de carregamento e toasts de erro).

---

### Fase 4: Registro de Sessões & Métricas de Estatísticas (Stats)
Transfere a lógica de cálculo de minutos focados e sequências (streaks) do cliente local para um serviço robusto no back-end.

- [x] **Modelagem da Entidade FocusSession** *(concluída em 30/09/2026 — relação com `Task` usa `onDelete: SetNull` em vez de `Cascade`, preservando o histórico de foco e as stats do usuário mesmo se a tarefa for deletada)*
  - [x] Declarar o modelo `FocusSession` no `schema.prisma` associado ao `User` e opcionalmente à `Task`.
  - [x] **Atenção:** Nomear a tabela/modelo explicitamente como `FocusSession` para evitar conflito direto com o modelo de persistência de sessão de login (`Session`) utilizado pelo Better Auth.
- [ ] **Fluxo de Registro de Ciclo (POST /sessions)**
  - [ ] Implementar a validação Zod contendo tipo de ciclo (`focus`, `shortBreak`, `longBreak`) e duração.
  - [ ] **Proteção de Idempotência:** Adicionar o campo `clientSessionId` (UUID gerado pelo front-end no início da contagem) para rejeitar registros duplicados decorrentes de múltiplos cliques ou instabilidades de rede.
  - [ ] Desenvolver o gatilho automático: Ao registrar um ciclo do tipo `focus` vinculado a um `taskId`, incrementar automaticamente o tempo gasto na tarefa (`timeSpentMinutes`) e o contador de pomodoros concluídos na entidade `Task`.
- [ ] **Lógica de Agregação de Estatísticas (GET /sessions/stats)**
  - [ ] Desenvolver algoritmo no back-end para cálculo de:
    - [ ] Tempo de foco total acumulado hoje.
    - [ ] Número de sessões concluídas hoje.
    - [ ] Sequência de dias consecutivos com foco (streak), considerando o fuso horário configurado pelo usuário.
    - [ ] Média diária baseada nos dias ativos de uso.
    - [ ] Relatório agregado dos últimos 7 dias com contagem exata de minutos de foco por dia para alimentar o gráfico de barras.
- [ ] **Sincronização de Estatísticas no Front-end**
  - [ ] Atualizar o hook `useStats` para realizar fetch dinâmico do endpoint `/sessions/stats`.
  - [ ] Desenvolver mecanismos locais de cache/fallback para evitar requisições redundantes a cada abertura do temporizador.

---

### Fase 5: Configurações do Temporizador (Settings)
Garante a persistência das durações personalizadas do Pomodoro e transições entre múltiplos dispositivos.

- [x] **Modelagem de TimerSettings** *(concluída em 30/09/2026 — corrigido typo `longBreaakDuration`→`longBreakDuration`; `userId` deixou de ser a PK direta, agora usa `id` próprio + `userId @unique` para manter o mesmo padrão dos demais models)*
  - [x] Declarar o modelo `TimerSettings` no `schema.prisma` com relação `1-to-1` estrita com `User`.
  - [x] Configurar os valores padrão canônicos na inicialização: `focusDuration: 25`, `shortBreakDuration: 5`, `longBreakDuration: 15`.
- [ ] **Endpoints de Configurações**
  - [ ] Criar rota `GET /settings` que devolve as preferências do usuário autenticado ou os valores padrão de fallback caso não existam no banco.
  - [ ] Criar rota `PUT /settings` aplicando validação Zod (valores permitidos entre 1 e 180 minutos) para atualizar as durações salvas.
- [ ] **Migração Silenciosa**
  - [ ] Ao fazer login no Next.js pela primeira vez, sincronizar as configurações configuradas no `localStorage` do dispositivo para o back-end silenciosamente de maneira transparente.

---

### Fase 6: Documentação Avançada, Cobertura de Testes & Deploy
Fase final focada em garantir a qualidade do software em longo prazo e disponibilizá-lo para uso externo.

- [ ] **Documentação Interativa (Swagger)**
  - [ ] Registrar e configurar os plugins `@fastify/swagger` e `@fastify/swagger-ui`.
  - [ ] Integrar os esquemas Zod diretamente às definições de rotas para autogeração de contratos de dados em `GET /docs`.
- [ ] **Garantia de Qualidade (Testes)**
  - [ ] Implementar testes de integração básicos para o fluxo de autenticação e proteção de rotas privadas utilizando Vitest ou Jest com Supertest.
  - [ ] Adicionar rotinas de verificação de concorrência e idempotência no registro de sessões.
- [ ] **Pipeline de CI/CD & Deploy Bare-Metal**
  - [ ] Configurar scripts automatizados de Build de TypeScript e aplicação de migrações em servidores remotos bare-metal (como instâncias EC2 ou servidores dedicados com gerenciadores de processo do tipo `pm2`).
