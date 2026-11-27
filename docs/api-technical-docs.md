# Documentação Técnica da API: Routines

Esta documentação fornece uma visão técnica detalhada sobre a arquitetura do projeto **routines-api**, mapeamento relacional do banco de dados e contratos de dados das rotas de integração planejadas. O objetivo é assegurar o alinhamento completo entre as equipes de desenvolvimento e facilitar a manutenção sustentada da plataforma.

---

## 🏗️ 1. Padrões de Arquitetura e Organização de Camadas

A API adota os princípios da **Clean Architecture** adaptada para o framework **Fastify** com **TypeScript**. A estrutura de pastas incentiva a separação estrita de responsabilidades por domínios encapsulados (módulos), simplificando a escrita de testes isolados e reduzindo acoplamentos indesejados.

```text
Request ────> Controller ────> Service ────> Repository ────> Prisma Client ────> PostgreSQL
                 │                                                
                 └── (Zod Schemas & Middlewares)
```

### Responsabilidades Claras por Camada

| Camada | Função Principal | Restrições Estritas |
| :--- | :--- | :--- |
| **Controller** | Intercepta requisições HTTP, valida os parâmetros de entrada com esquemas Zod e delega para o serviço adequado. | **Nunca** deve conter lógica de negócio ou acessar o Prisma diretamente. |
| **Service** | Centraliza todas as regras de negócio, checagem de propriedade de recursos, cálculos estatísticos e integridade. | **Nunca** deve acessar o banco diretamente ou ser importado na camada Repository. |
| **Repository** | Realiza consultas e inserções SQL encapsuladas por meio do Prisma Client. | **Nunca** deve processar regras de negócio ou lógica relacional complexa fora de queries. |
| **Schema (Zod)** | Valida formatos de dados que entram na API em nível de transporte HTTP. | **Nunca** deve conter dependências de conexão ao banco de dados. |
| **Middleware** | Executa validações transversais como autenticação (Better Auth), CORS, e controle de limites de requisições. | **Nunca** deve manipular estados do domínio ou lógica de negócio específica de um recurso. |

---

## 🗄️ 2. Modelagem de Dados (schema.prisma)

O banco de dados PostgreSQL utiliza identificadores baseados em **UUID** e datas padronizadas em **UTC**. O mapeamento está dividido em duas frentes de tabelas: Tabelas de Infraestrutura de Sessão (gerenciadas e exigidas pelo **Better Auth**) e as Tabelas de Domínio da Aplicação (regras do Pomodoro e tarefas do usuário).

### Resolução de Conflito de Nomenclatura Crítico
> **Nota do Tech Lead:** O Better Auth utiliza nativamente um modelo de tabela chamado `Session` para controlar os logins ativos dos usuários. Para evitar conflitos de escopo e imports ambíguos no Prisma Client, a entidade de registros de ciclos de Pomodoro é modelada explicitamente sob a nomenclatura **`FocusSession`**.

```text
+-------------------+             +--------------------+
|       User        |             |   TimerSettings    |
+-------------------+             +--------------------+
| id (PK)           | 1 ------- 1 | id (PK)            |
| email             |             | userId (FK)        |
+-------------------+             | focusDuration      |
  | 1         1 |                 | shortBreakDuration |
  |           |                   | longBreakDuration  |
  | 1         | 1                 +--------------------+
  |           +---------+
  | N                   | N
+-------------------+ +--------------------+
|       Task        | |    FocusSession    |
+-------------------+ +--------------------+
| id (PK)           | | id (PK)            |
| userId (FK)       | | userId (FK)        |
| title             | | taskId (FK, opt)   |
| pomodorosNeeded   | | type               |
| pomodorosCompleted| | durationMinutes    |
| timeSpentMinutes  | | completedAt        |
+-------------------+ +--------------------+
```

### Definições dos Modelos do Prisma

```prisma
// --------------------------------------------------
// 1. Modelos Exigidos pelo Better Auth
// --------------------------------------------------

model User {
  id            String         @id @default(uuid())
  name          String?
  email         String         @unique
  emailVerified Boolean        @default(false)
  image         String?
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
  
  // Relações do Better Auth
  sessions      Session[]
  accounts      Account[]
  
  // Relações de Domínio (Cascade Delete)
  tasks         Task[]
  focusSessions FocusSession[]
  timerSettings TimerSettings?

  @@map("user")
}

model Session {
  id        String   @id @default(uuid())
  userId    String
  token     String   @unique
  expiresAt DateTime
  ipAddress String?
  userAgent String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("session")
}

model Account {
  id           String    @id @default(uuid())
  userId       String
  providerId   String
  accountId    String
  accessToken  String?
  refreshToken String?
  idToken      String?
  expiresAt    DateTime?
  password     String?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt
  user         User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("account")
}

model Verification {
  id         String   @id @default(uuid())
  identifier String
  value      String
  expiresAt  DateTime
  createdAt  DateTime? @default(now())
  updatedAt  DateTime? @updatedAt

  @@map("verification")
}

// --------------------------------------------------
// 2. Modelos de Domínio do Routines
// --------------------------------------------------

model Task {
  id                 String         @id @default(uuid())
  userId             String
  title              String
  pomodorosNeeded    Int            @default(1)
  pomodorosCompleted Int            @default(0)
  timeSpentMinutes   Int            @default(0)
  completed          Boolean        @default(false)
  createdAt          DateTime       @default(now())
  updatedAt          DateTime       @updatedAt
  
  user               User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  focusSessions      FocusSession[]

  @@map("task")
}

model FocusSession {
  id              String   @id @default(uuid())
  userId          String
  taskId          String?
  type            String   // "focus" | "shortBreak" | "longBreak"
  durationMinutes Int
  completedAt     DateTime @default(now())
  
  user            User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  task            Task?    @relation(fields: [taskId], references: [id], onDelete: SetNull)

  @@map("focus_session")
}

model TimerSettings {
  id                 String   @id @default(uuid())
  userId             String   @unique
  focusDuration      Int      @default(25)
  shortBreakDuration Int      @default(5)
  longBreakDuration  Int      @default(15)
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
  
  user               User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("timer_settings")
}
```

---

## 🌐 3. Contratos das Rotas e Especificações dos Endpoints

A API deve responder em formato JSON estrito, padronizando o envelopamento das repostas.

### Padronização de Envelopes HTTP

#### Resposta de Sucesso:
```json
{
  "data": { ... }
}
```

#### Resposta de Erro:
```json
{
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "A tarefa informada não existe ou pertence a outro usuário."
  }
}
```

---

### Mapeamento Detalhado de Endpoints

### 🔑 Autenticação (Sob responsabilidade do Better Auth)
*   **POST `/api/auth/register`** (Público)
    *   *Payload:* `{ "email": "dev@routines.com", "password": "senha_ultra_segura_123", "name": "Dev Sênior" }`
    *   *Resposta (200):* Informações da conta recém-criada e envio automático do cookie HTTP Only com a sessão de acesso.
*   **POST `/api/auth/login`** (Público)
    *   *Payload:* `{ "email": "dev@routines.com", "password": "senha_ultra_segura_123" }`
    *   *Resposta (200):* Autenticação bem-sucedida e cookie de sessão ativado.

---

### 📋 Módulo de Tarefas (Protegido por Autenticação)
Todas as operações de escrita e leitura de tarefas extraem o `userId` implicitamente através da validação da sessão no back-end.

*   **GET `/tasks`**
    *   *Resposta (200):* Lista de tarefas cadastradas do usuário autenticado.
    *   *Exemplo de Retorno:*
        ```json
        {
          "data": [
            {
              "id": "7809a978-e588-469b-ad75-b9f1d0eeef70",
              "title": "Finalizar modelagem do banco",
              "pomodorosNeeded": 3,
              "pomodorosCompleted": 1,
              "timeSpentMinutes": 25,
              "completed": false,
              "createdAt": "2026-09-08T12:00:00.000Z"
            }
          ]
        }
        ```

*   **POST `/tasks`**
    *   *Payload:* `{ "title": "Estudar arquitetura Fastify", "pomodorosNeeded": 2 }`
    *   *Resposta (201):* Tarefa criada com as métricas iniciais zeradas.

*   **PUT `/tasks/:id`**
    *   *Payload (Parcial):* `{ "title": "Novo Título", "pomodorosCompleted": 2, "completed": true }`
    *   *Resposta (200):* Retorna a entidade `Task` atualizada após checar se o ID pertence ao usuário requerente (caso contrário, lança erro `404`).

*   **DELETE `/tasks/:id`**
    *   *Resposta (204):* Sucesso sem conteúdo de retorno.

---

### ⏱️ Módulo de Sessões e Estatísticas (Protegido por Autenticação)

*   **POST `/sessions`**
    *   *Payload:*
        ```json
        {
          "taskId": "7809a978-e588-469b-ad75-b9f1d0eeef70",
          "type": "focus",
          "durationMinutes": 25,
          "clientSessionId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"
        }
        ```
    *   *Efeitos de Borda no Servidor:*
        1. Valida se o `clientSessionId` já foi registrado para evitar duplicidade de logs.
        2. Registra o ciclo `FocusSession`.
        3. Se `type === "focus"`, localiza a tarefa informada e incrementa `timeSpentMinutes` em +25 e `pomodorosCompleted` em +1.
    *   *Resposta (201):* Retorna a sessão cadastrada com timestamp do servidor. Reenvios com a mesma chave pelo mesmo usuário retornam 409 (`SESSION_ALREADY_RECORDED`).

*   **GET `/sessions/stats`**
    *   Retorna as métricas formatadas e pré-calculadas em nível de banco de dados, reduzindo o processamento no front-end.
    *   *Resposta (200):*
        ```json
        {
          "data": {
            "focusTimeToday": "2h 15m",
            "sessionsToday": 6,
            "focusSessionsToday": 5,
            "streak": 5,
            "averagePerDay": "1h 45m",
            "last7Days": [
              { "day": "qua.", "minutes": 120 },
              { "day": "qui.", "minutes": 150 },
              { "day": "sex.", "minutes": 90 },
              { "day": "sab.", "minutes": 0 },
              { "day": "dom.", "minutes": 0 },
              { "day": "seg.", "minutes": 100 },
              { "day": "ter.", "minutes": 135 }
            ]
          }
        }
        ```

---

### ⚙️ Configurações do Temporizador (Protegido por Autenticação)

*   **GET `/settings`**
    *   *Resposta (200):* Retorna a configuração de cronômetro do usuário atual ou os valores padrão caso ele nunca tenha alterado.
    *   *Exemplo:*
        ```json
        {
          "data": {
            "focusDuration": 25,
            "shortBreakDuration": 5,
            "longBreakDuration": 15
          }
        }
        ```

*   **PUT `/settings`**
    *   *Payload:* `{ "focusDuration": 30, "shortBreakDuration": 10, "longBreakDuration": 20 }`
    *   *Validação:* Valores devem estar entre 1 e 180 (minutos).
    *   *Resposta (200):* Preferências atualizadas persistidas na nuvem.

O campo opcional `timezone` em `PUT /settings` aceita nomes da base de fusos do PostgreSQL, como `America/Sao_Paulo`. Omiti-lo preserva o fuso salvo. A resposta inclui o fuso efetivo, com padrão `UTC`.
