# Habilidades Técnicas, Diretrizes de Código e Boas Práticas: Routines

Este documento consolida as competências exigidas para o desenvolvimento e manutenção dos ecossistemas de **routines** (Front-end) e **routines-api** (Back-end), acompanhadas de observações críticas de engenharia, análise de possíveis gargalos de desempenho e padrões de código sugeridos.

---

## 🧠 1. Matriz de Habilidades Técnicas (Skills) e Conceitos-Chave

Para manter a evolução sustentável de ambos os projetos, o desenvolvedor ou equipe técnica deve dominar as seguintes stacks de tecnologias e padrões de projeto:

### No Front-end (Next.js & React)
*   **Next.js 16 (App Router):** Compreensão do ciclo de vida de componentes no Client side, comportamento de cache dinâmico de páginas, roteamento baseado em arquivos, metadados dinâmicos e geração de imagens de OpenGraph em tempo de execução (`ImageResponse`).
*   **React 19 Hooks & Padrões Avançados:** Domínio no uso inteligente de hooks customizados e hooks declarativos estruturados por responsabilidade única. Uso de `useRef` para salvaguardar callbacks instáveis sem reiniciar dependências de efeitos colaterais de temporizadores (`setInterval`).
*   **Estilização Utility-First (Tailwind CSS v4):** Familiaridade com a nova API declarativa baseada na diretiva `@theme inline` no CSS, gerenciamento refinado de design tokens dinâmicos para suporte nativo a temas claros/escuros (`oklch` colors) e otimizações de animações para fins de acessibilidade (`prefers-reduced-motion`).
*   **Arquitetura Orientada a Eventos no Navegador:** Domínio no uso do mecanismo `CustomEvent` global para sincronizar múltiplos estados de componentes independentes a partir do `localStorage` (padrão utilizado no hook customizado `useStorage`), reduzindo overhead de re-renderizações e evitando a introdução desnecessária de bibliotecas pesadas de estado global (Zustand, Redux).

### No Back-end (Fastify & Prisma)
*   **Fastify Ecosystem:** Domínio sobre o ciclo de vida de requisições no Fastify (Hooks: `onRequest`, `preHandler`), sistema modular de plugins (encapsulamento de rotas e decoradores) e alta performance de parsing JSON comparado ao Express tradicional.
*   **Prisma ORM & PostgreSQL:** Proficiência em modelagem relacional, gerenciamento de migrações em bancos de dados relacionais locais, estratégias de relacionamento (1-to-1, 1-to-N, N-to-M), controle de exclusões em cascata (`onDelete: Cascade`), e otimizações de queries complexas utilizando junções explícitas ou filtros de agregação.
*   **Segurança no Tráfego de Dados:** Conhecimento de políticas robustas de CORS com transmissão segura de cookies (`credentials: include`), cabeçalhos de segurança Helmet, controle de taxa de requisições (Rate Limit) integrado a middlewares de rotas de login, e armazenamento seguro de dados sensíveis e credenciais (Better Auth).
*   **TypeScript Avançado (Strict Mode):** Escrita de tipos restritos, tipagem estática de interfaces REST, uso avançado de tipos genéricos para wrappers de dados e correspondência sem perdas entre as entidades do Prisma e a camada de transporte HTTP (DTOs).

---

## 🔍 2. Observações, Gargalos de Desempenho e Pontos de Atenção

Como Tech Lead Sênior, selecionei os quatro temas de engenharia de maior risco no desenvolvimento desta arquitetura para serem tratados prioritariamente:

### Gargalo 1: Cálculo Dinâmico de Estatísticas (Stats)
A rota `GET /sessions/stats` calcula o tempo focado de hoje, médias diárias, streaks e relatórios de 7 dias baseados em agregação de registros de dados históricos na tabela `FocusSession`.

*   **O Risco:** À medida que o usuário acumula anos de dados, realizar varreduras completas (*Full Table Scan*) a cada requisição tornará o tempo de resposta da API insustentável.
*   **A Solução Recomendada:**
    1.  **Criação de Índices:** Incluir um índice composto no banco na tabela `FocusSession` abrangendo os campos `userId`, `completedAt` e `type` para otimizar os filtros de agregação temporal:
        ```prisma
        // No schema.prisma
        model FocusSession {
          // ...
          @@index([userId, completedAt, type])
        }
        ```
    2.  **Agregações em Background (Pre-calculated Stats):** Se o banco crescer de maneira extrema, adotar uma tabela separada de agregados diários do usuário. Um worker em background consolida as sessões da véspera e atualiza a tabela de agregados, permitindo que a rota de estatísticas leia apenas 1 linha em vez de realizar somas dinâmicas sobre milhares de registros.

---

### Gargalo 2: Idempotência no Registro de Ciclos (POST /sessions)
Oscilações de rede (especialmente comuns em dispositivos móveis) podem fazer com que o botão "Concluir ciclo" seja disparado múltiplas vezes devido ao reenvio de pacotes pelo navegador em caso de timeouts aparentes.

*   **O Risco:** Métricas infladas, streaks calculados incorretamente e duplicação injustificada de tempo dedicado nas tarefas associadas.
*   **A Solução Recomendada:**
    *   Exigir o envio de uma chave UUID única de idempotência pelo cliente (`clientSessionId`). Essa chave deve ser gerada no navegador no exato momento em que o cronômetro do Pomodoro inicia um ciclo de foco.
    *   No back-end, criar uma tabela em cache (como Redis) ou aplicar uma restrição de unicidade temporária. Se uma requisição chegar com um `clientSessionId` que já consta no banco para o respectivo usuário, a API rejeita a transação com `409 Conflict` ou apenas retorna o recurso já criado sem duplicar dados.

---

### Gargalo 3: Transição Segura e Migração do localStorage
A migração de um modelo 100% focado em localStorage para sincronização em nuvem é o ponto mais crítico da experiência do usuário (UX).

*   **O Risco:** Limpar o armazenamento local de forma intempestiva e causar perda permanente de dados históricos em caso de erro na requisição de importação para a API.
*   **A Solução Recomendada (Estratégia de Migração Segura):**
    1.  **Migração por Demanda (Lazy Migration):** Após a conclusão do login, o front-end verifica se existem tarefas ou sessões no `localStorage`.
    2.  **Confirmação Ativa:** Apresentar um modal amigável: *"Encontramos dados salvos localmente neste navegador. Deseja unificar seu histórico com sua conta online?"*.
    3.  **Fluxo de Importação Idempotente:** O front-end envia um lote contendo todo o payload de dados antigos do `localStorage` para uma rota específica de sincronização em lote (`POST /tasks/sync`). O back-end lê os IDs antigos ou títulos e cria os registros correspondentes que ainda não existem para o usuário autenticado.
    4.  **Fallback antes de Apagar:** O front-end **nunca** apaga os dados locais imediatamente após o envio bem-sucedido. Em vez disso, altera um sinalizador local (ex: `routines:migrated = true`) para deixar os dados locais desativados, porém mantendo o backup físico no dispositivo por pelo menos 30 dias caso o usuário precise reverter.

---

### Gargalo 4: Manipulação Incorreta de Fusos Horários (Timezones)
O cálculo da sequência de dias consecutivos focados (streak) depende diretamente do fuso horário do usuário. Se o back-end usar apenas a hora UTC pura do servidor para agrupar as sessões, usuários em fusos horários diferentes (como UTC-3 no Brasil) podem ter suas sequências quebradas ou registradas no dia incorreto.

*   **O Risco:** Usuários perdendo streaks legítimos devido a agrupamentos realizados sob o dia civil do servidor (UTC).
*   **A Solução Recomendada:**
    *   A API do back-end deve aceitar um cabeçalho personalizado na requisição HTTP contendo o timezone atualizado do usuário (ex: `X-User-Timezone: America/Sao_Paulo`) ou salvar essa preferência no perfil do usuário (`TimerSettings`).
    *   No momento de agrupar as sessões por dia no banco de dados para calcular os streaks ou o gráfico de 7 dias, aplicar transformações temporais baseadas no fuso horário informado:
        ```sql
        -- Exemplo conceitual do comportamento esperado no banco de dados via Prisma/SQL
        SELECT (completedAt AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date, SUM(durationMinutes)
        FROM focus_session
        WHERE userId = 'uuid'
        GROUP BY 1;
        ```
