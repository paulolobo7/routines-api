# Roadmap e Checklists de Desenvolvimento: Routines API

Este documento estabelece o roadmap estratégico passo a passo para a construção, consolidação e finalização do **routines-api** (Back-end) integrado ao **routines** (Front-end). Como Tech Lead, dividi o plano em etapas incrementais e checklists acionáveis de acordo com as decisões arquiteturais canônicas do projeto.

---

## 📅 Visão Geral do Roadmap

| Fase | Escopo | Entregas da API em dev em 28/11/2026 |
|---|---|---|
| 1 | Fundação | Servidor, migrations, tratamento de erros e health check testado |
| 2 | Autenticação | Better Auth, perfil, sessão por cookie e CORS testado em Chromium |
| 3 | Tarefas | CRUD e importação idempotente com testes entre contas |
| 4 | Sessões e estatísticas | Registro de ciclos e agregação no fuso do usuário |
| 5 | Configurações | Consulta e atualização das preferências por usuário |
| 6 | Qualidade e deploy | Swagger UI e CI da API implementados. Hospedagem de produção em aberto |

O [checklist de execução](../spec/task.md) acompanha o estado de cada entrega. As etapas abaixo descrevem o escopo planejado.

O [guia de integração do painel](integracao-frontend.md) detalha o registro de ciclos, a fila de reenvio, os ajustes e a importação de tarefas.

## 🛠️ Checklists Acionáveis por Fase

### Fase 1: Configuração Inicial & Fundação (Banco de Dados & Prisma)
O objetivo desta fase é estabelecer o esqueleto da aplicação Fastify estruturado em camadas e conectá-lo a um banco de dados PostgreSQL.

- **Configuração do Ambiente Local** *(Configurado via Docker Compose)*
  - Configurar o PostgreSQL 16 (Configurado e ativo via Docker Compose na porta 5432, conforme `api-docker-setup.md`).
  - Criar a role `routines` e a base de dados `routines`.
  - Validar acesso local via CLI (`psql` via container) ou ferramenta visual.
- **Variáveis de Ambiente & Configurações**
  - Criar o arquivo `.env` na raiz do projeto com as credenciais do banco e secrets necessários.
  - Criar o `.env.example` com placeholders claros de todas as variáveis. *(Reescrito em 05/11/2026 — removidas as chaves JWT do plano legado, adicionados `PORT`, `CLIENT_ORIGIN` e o bloco `POSTGRES_*`; também retirado do `.gitignore` para passar a ser versionado)*
  - Implementar o validador de ambiente baseado em Zod em `src/config/env.ts`. Garantir que a API interrompa a inicialização caso alguma variável crítica falte.
- **Definição da Infraestrutura do Prisma**
  - Configurar o arquivo `prisma.config.ts` para carregar o schema local.
  - Definir o `schema.prisma` básico contendo o datasource PostgreSQL e os geradores de client correspondentes.
- **Servidor Fastify Base**
  - Implementar `src/app.ts` registrando os plugins iniciais essenciais:
    - `@fastify/cors` (restrito à origem exata do front-end com `credentials: true`).
    - `@fastify/helmet` para reforçar cabeçalhos HTTP de segurança.
    - `@fastify/rate-limit` para proteção contra força bruta (limite padrão: 100 requisições/minuto).
  - Criar o endpoint público e leve de verificação de integridade `GET /health`.
  - Estruturar o ponto de entrada principal em `src/server.ts` para ouvir a porta correta em `0.0.0.0` (essencial para compatibilidade de rede).

---

### Fase 2: Autenticação Segura (Better Auth)
Esta fase substitui o plano legado de geração manual de JWTs complexos por uma integração profissional com o **Better Auth**, garantindo controle de sessão via cookies `HttpOnly` com proteção máxima.

- **Configuração do Schema do Better Auth** *(modelagem concluída em 30/09/2026 — corrigidos typos `acessToken`→`accessToken` e `indentifier`→`identifier`, campo `expiresAt` unificado em `Account` (antes eram dois campos separados), e adicionado `@@map` em todos os models para snake_case no Postgres)*
  - Adicionar os modelos canônicos do Better Auth no `schema.prisma`:
    - `User` (User UUID primário)
    - `Session` (Sessão com token e tempo de expiração)
    - `Account` (Credenciais, hash de senha e vinculações)
    - `Verification` (Armazenamento temporário de verificação de e-mail/recuperação)
  - Gerar os clients e aplicar a primeira migração no PostgreSQL: `pnpm db:migrate`. *(05/11/2026 — migration `20261105234218_init` aplicada; Prisma Client gerado em `src/generated/prisma`)*
- **Inicialização do Better Auth no Back-end**
  - Criar o serviço de inicialização em `src/shared/utils/auth.ts` configurando o adapter do Prisma.
  - Configurar chaves cruciais: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e `trustedOrigins`.
  - Montar e registrar as rotas do Better Auth sob o prefixo `/api/auth/*` exposto pelo Fastify.
- **Segurança de Sessão**
  - Configurar cookies seguros para o ambiente (Strict SameSite, secure flags).
  - Criar o middleware `auth.middleware.ts` em `src/shared/middlewares/` para interceptar rotas de domínio e extrair a sessão válida via `auth.api.getSession(request)`.
- **Integração Básica com o Front-end**
  - Instalar o cliente correspondente do Better Auth no projeto Next.js.
  - Construir as interfaces e fluxos de tela essenciais: Cadastro (`/register`), Login (`/login`) e botão de Logout.
  - Validar a transmissão automática dos cookies `HttpOnly` nas requisições através do parâmetro `credentials: 'include'`.

---

### Fase 3: Gerenciamento e Sincronização de Tarefas (Piloto de Integração)
O objetivo desta fase é validar o fluxo completo entre o front-end Next.js e o back-end em uma rota de domínio autenticada.

- **Modelagem da Entidade Task** *(concluída em 30/09/2026 — corrigido typo `timeSpentMinuted`→`timeSpentMinutes` e adicionado `@default(1)` em `pomodorosNeeded`)*
  - Declarar o modelo `Task` no `schema.prisma` com relação `1-to-N` com o usuário, IDs baseados em UUID e campos de auditoria (`createdAt`, `updatedAt`).
  - Configurar regras de Cascade Delete para eliminar tarefas do usuário se a conta correspondente for apagada.
  - Gerar o client atualizado com `pnpm db:generate`. *(05/11/2026 — gerado junto da migration `init`)*
- **Desenvolvimento das Camadas de Domínio (Task)**
  - Criar `tasks.schema.ts` contendo as regras de validação Zod para payload de criação e atualização de tarefas.
  - Criar `tasks.repository.ts` contendo as chamadas SQL abstratas via Prisma Client.
  - Criar `tasks.service.ts` implementando as validações de regra de negócio (garantir que um usuário só manipule suas próprias tarefas).
  - Criar `tasks.controller.ts` mapeando os inputs HTTP, chamando o serviço e devolvendo a resposta sob o wrapper `{ data: ... }`.
  - Registrar as rotas autenticadas sob o prefixo `/tasks`:
    - `GET /tasks` -> Lista as tarefas do usuário autenticado.
    - `POST /tasks` -> Cria uma nova tarefa associando-a ao ID do usuário da sessão.
    - `PUT /tasks/:id` -> Atualiza dados e status de conclusão de uma tarefa.
    - `DELETE /tasks/:id` -> Remove a tarefa fisicamente.
- **Migração e Integração do Front-end (Next.js)**
  - Criar um cliente HTTP tipado nativo que respeite as respostas e regras de cookies.
  - Substituir o hook `useStorage` na renderização das tarefas por uma integração real com a API.
  - Desenvolver a tela ou modal de **Importação Opcional de Dados**. Permitir que o usuário carregue dados antigos do `localStorage` de tarefas para o banco de dados de maneira idempotente.
  - Adicionar tratamento de estados pendentes e falhas de rede na UI (esqueletos de carregamento e toasts de erro).

---

### Fase 4: Registro de Sessões & Métricas de Estatísticas (Stats)
Transfere a lógica de cálculo de minutos focados e sequências (streaks) do cliente local para um serviço robusto no back-end.

- **Modelagem da Entidade FocusSession** *(concluída em 30/09/2026 — relação com `Task` usa `onDelete: SetNull` em vez de `Cascade`, preservando o histórico de foco e as stats do usuário mesmo se a tarefa for deletada)*
  - Declarar o modelo `FocusSession` no `schema.prisma` associado ao `User` e opcionalmente à `Task`.
  - **Atenção:** Nomear a tabela/modelo explicitamente como `FocusSession` para evitar conflito direto com o modelo de persistência de sessão de login (`Session`) utilizado pelo Better Auth.
- **Fluxo de Registro de Ciclo (POST /sessions)**
  - Implementar a validação Zod contendo tipo de ciclo (`focus`, `shortBreak`, `longBreak`) e duração.
  - **Proteção de Idempotência:** Adicionar o campo `clientSessionId` (UUID gerado pelo front-end no início da contagem) para rejeitar registros duplicados decorrentes de múltiplos cliques ou instabilidades de rede.
  - Desenvolver o gatilho automático: Ao registrar um ciclo do tipo `focus` vinculado a um `taskId`, incrementar automaticamente o tempo gasto na tarefa (`timeSpentMinutes`) e o contador de pomodoros concluídos na entidade `Task`.
- **Lógica de Agregação de Estatísticas (GET /sessions/stats)**
  - Desenvolver algoritmo no back-end para cálculo de:
    - Tempo de foco total acumulado hoje.
    - Número de sessões concluídas hoje.
    - Sequência de dias consecutivos com foco (streak), considerando o fuso horário configurado pelo usuário.
    - Média diária baseada nos dias ativos de uso.
    - Relatório agregado dos últimos 7 dias com contagem exata de minutos de foco por dia para alimentar o gráfico de barras.
- **Sincronização de Estatísticas no Front-end**
  - Atualizar o hook `useStats` para realizar fetch dinâmico do endpoint `/sessions/stats`.
  - Desenvolver mecanismos locais de cache/fallback para evitar requisições redundantes a cada abertura do temporizador.

---

### Fase 5: Configurações do Temporizador (Settings)
Garante a persistência das durações personalizadas do Pomodoro e transições entre múltiplos dispositivos.

- **Modelagem de TimerSettings** *(concluída em 30/09/2026 — corrigido typo `longBreaakDuration`→`longBreakDuration`; `userId` deixou de ser a PK direta, agora usa `id` próprio + `userId @unique` para manter o mesmo padrão dos demais models)*
  - Declarar o modelo `TimerSettings` no `schema.prisma` com relação `1-to-1` estrita com `User`.
  - Configurar os valores padrão canônicos na inicialização: `focusDuration: 25`, `shortBreakDuration: 5`, `longBreakDuration: 15`.
- **Endpoints de Configurações**
  - Criar rota `GET /settings` que devolve as preferências do usuário autenticado ou os valores padrão de fallback caso não existam no banco.
  - Criar rota `PUT /settings` aplicando validação Zod (valores permitidos entre 1 e 180 minutos) para atualizar as durações salvas.
- **Migração Silenciosa**
  - Ao fazer login no Next.js pela primeira vez, sincronizar as configurações configuradas no `localStorage` do dispositivo para o back-end silenciosamente de maneira transparente.

---

### Fase 6: Documentação Avançada, Cobertura de Testes & Deploy
Fase final focada em garantir a qualidade do software em longo prazo e disponibilizá-lo para uso externo.

- **Documentação Interativa (Swagger)**
  - Registrar e configurar os plugins `@fastify/swagger` e `@fastify/swagger-ui`.
  - Integrar os esquemas Zod diretamente às definições de rotas para autogeração de contratos de dados em `GET /docs`.
- **Garantia de Qualidade (Testes)**
  - Implementar testes de integração básicos para o fluxo de autenticação e proteção de rotas privadas utilizando Vitest ou Jest com Supertest.
  - Adicionar rotinas de verificação de concorrência e idempotência no registro de sessões.
- [x] **CI da API** com lint, tipos, build, migrations e testes.
- [ ] **Hospedagem de produção**. Escolher entre plataforma gerenciada e servidor administrado pela equipe. Registrar a decisão junto com a estratégia de banco, backups, monitoramento e migrations.
- [ ] Validar cookies, CORS e sessão nos domínios HTTPS escolhidos.
