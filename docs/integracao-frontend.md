# Integração do painel Routines com a API

Guia para implementar a sincronização do painel após a reestruturação. Referências de 29/11/2026: [frontend em dev-restructure](https://github.com/paulolobo7/routines/tree/1a3eb2f) e [API em dev](https://github.com/paulolobo7/routines-api/tree/0bb6bab). Os critérios de aceite abaixo descrevem o resultado esperado da implementação.

| Fluxo do painel | Contrato disponível | Dependência de backend |
|---|---|---|
| Concluir um ciclo e consultar a Semana | `POST /sessions`, `GET /sessions/stats` e `GET /tasks` | Alinhar o limite de pomodoros concluídos da tarefa |
| Recuperar ciclos pendentes | Mesmo `POST /sessions`, com UUID estável por ciclo | Aceitar a hora original de conclusão |
| Salvar ajustes | `GET /settings` e `PUT /settings` | Disponíveis |
| Importar tarefas de visitante | `POST /tasks/sync` e `GET /tasks` | Disponíveis |

**Conexão e identidade.** Reutilizar o cliente HTTP em `src/lib/api.ts`. Ele usa `NEXT_PUBLIC_API_URL`, envia o cookie com `credentials: "include"` e extrai `data` da resposta. A origem do frontend deve coincidir com `CLIENT_ORIGIN` na API. O servidor identifica a conta pelo cookie. Enquanto o Better Auth resolve a sessão, aguardar antes de carregar ou gravar dados de visitante. Ao trocar de conta, descartar respostas atrasadas da conta anterior e trocar também o cache e a fila ativos. O contrato das rotas está disponível em `/docs`. [Cliente do frontend](https://github.com/paulolobo7/routines/blob/1a3eb2f/src/lib/api.ts) · [OpenAPI](../src/config/openapi.ts)

## 1. Registrar ciclos e alimentar a tela Semana

Hoje a conclusão do timer grava o histórico local e só enfileira para a API os focos com tarefa. O botão de registro manual altera os contadores por `PUT /tasks/:id`. Para a conta autenticada, encaminhar os dois caminhos à mesma operação de registro. Gerar um UUID por ciclo do timer ou por ação manual e reutilizá-lo em todas as tentativas desse registro. Para visitante, manter o histórico local. [Timer](https://github.com/paulolobo7/routines/blob/1a3eb2f/src/app/page.tsx) · [Registro manual](https://github.com/paulolobo7/routines/blob/1a3eb2f/src/components/tasks-chapter.tsx)

Exemplo de corpo aceito hoje por `POST /sessions` para um foco sem tarefa:

```json
{"clientSessionId":"b9fb2847-63bd-4c62-86ba-a1cd06ba2d4e","type":"focus","durationMinutes":25}
```

Os tipos aceitos são `focus`, `shortBreak` e `longBreak`. A duração é inteira, de 1 a 180 minutos. Para um foco vinculado, incluir o UUID da tarefa da conta em `taskId`. Em caso de sucesso, a API devolve `201` com a sessão em `data`. Ela mesma soma os minutos e incrementa os pomodoros da tarefa na transação. Remover a atualização manual desses contadores via PUT nesse fluxo para evitar dupla contagem. [Contrato](../src/modules/sessions/sessions.schema.ts) · [Gravação](../src/modules/sessions/sessions.repository.ts)

Ao entrar na conta e após confirmar um registro, consultar `GET /sessions/stats`. Atualizar também a lista de tarefas quando houver vínculo. Para a Semana, usar `last7Days` (sete pares de `day` e `minutes`), `focusTimeToday`, `focusSessionsToday` e `streak`. O cartão de sessões do painel mostra focos. O campo `sessionsToday` também conta pausas. A média do painel atual considera dias ativos dos últimos sete dias, portanto deve ser derivada de `last7Days` para preservar esse significado. O campo `averagePerDay` considera todos os dias ativos do histórico. [Tela Semana](https://github.com/paulolobo7/routines/blob/1a3eb2f/src/components/week-chapter.tsx) · [Cálculo da API](../src/modules/sessions/stats.service.ts)

**Ajuste proposto na API.** Limitar o incremento de `pomodorosCompleted` ao planejado, inclusive com dois ciclos concorrentes. Continuar registrando cada sessão e todos os minutos. Hoje o incremento é incondicional.

**Aceite.** Registrar um foco sem tarefa e uma pausa deve acrescentar duas sessões e um foco ao dia. Registrar manualmente um foco com tarefa deve somar os minutos uma única vez. Após o ajuste da API, dois focos de 25 minutos numa tarefa planejada para um devem resultar em 1 de 1, 50 minutos e duas sessões de foco. Trocar de conta no mesmo navegador deve exibir a Semana da conta selecionada.

## 2. Recuperar sessões pendentes sem bloquear a fila

Ampliar a fila atual, restrita a focos com tarefa, para persistir por conta o UUID, o tipo, a duração, a tarefa opcional e o instante de conclusão em ISO 8601 com fuso. Gravar antes da primeira tentativa. Ao atualizar a aplicação, continuar lendo entradas antigas no formato `{ taskId, minutes, cycleId }` como focos com o UUID original. Entradas antigas podem não ter horário de término conhecido. [Fila existente](https://github.com/paulolobo7/routines/blob/1a3eb2f/src/hooks/useTasks.ts)

| Resultado de POST /sessions | Ação no frontend |
|---|---|
| 201 ou 409 com código SESSION_ALREADY_RECORDED | Confirmar o item, atualizar os dados da conta e avançar a fila |
| 404 com código TASK_NOT_FOUND | Reenviar sem taskId com o mesmo UUID. O foco ainda pode compor a Semana |
| 401 | Preservar o item até que a mesma conta volte a autenticar |
| Falha de rede, 429 ou 5xx | Manter o item para nova tentativa com o mesmo UUID |
| 400 de validação | Sinalizar o item que requer correção e permitir o processamento dos demais |

**Ordem de entrega.** O frontend já pode guardar `completedAt` localmente. Hoje esse campo pertence à resposta e o schema estrito rejeita o campo no pedido. Primeiro publicar na API o suporte opcional a `completedAt`, preservando a hora de recebimento como padrão quando o campo for omitido. Só então incluí-lo nos envios do frontend que conheçam o instante original. [Schema atual](../src/modules/sessions/sessions.schema.ts) · [Tratamento de duplicidade e tarefa ausente](../src/modules/sessions/sessions.service.ts)

**Aceite.** Recarregar a página após uma falha de rede e confirmar que o reenvio não duplica a sessão. Excluir a tarefa antes do reenvio e confirmar que o foco é salvo sem vínculo e o próximo item é processado. Após a mudança de contrato, terminar um foco às 23h55 e reenviá-lo às 00h05 deve contabilizá-lo no primeiro dia, no fuso salvo da conta.

## 3. Sincronizar ajustes e fuso da conta

Hoje o painel e o timer usam ajustes do navegador. Quando houver sessão, carregar `GET /settings` e compartilhar o resultado entre o painel, o timer e o registro manual. A API devolve as três durações e o fuso em `data`. Sem preferências gravadas, os valores são 25, 5, 15 e UTC. Ao salvar, enviar as três durações juntas, inclusive as que permaneceram iguais. [Hook atual](https://github.com/paulolobo7/routines/blob/1a3eb2f/src/hooks/useSettings.ts) · [Schema e padrões](../src/modules/settings/settings.schema.ts)

Exemplo de corpo para `PUT /settings`:

```json
{"focusDuration":30,"shortBreakDuration":5,"longBreakDuration":15,"timezone":"America/Sao_Paulo"}
```

As durações aceitam inteiros de 1 a 180. O fuso é opcional no PUT. Usar um identificador IANA, preservar a escolha já salva e tratar `400 INVALID_TIMEZONE` como falha de salvamento. Mostrar confirmação após o retorno e atualizar a Semana se o fuso mudar. Para levar preferências do visitante à conta, considerar que o GET devolve o mesmo conteúdo para uma conta nova e para quem salvou os valores padrão. Comparar com 25/5/15 não permite decidir com segurança se a conta já tinha preferências. Oferecer aplicar os valores locais quando houver divergência evita sobrescrever ajustes de outro dispositivo. [Serviço de configurações](../src/modules/settings/settings.service.ts)

**Aceite.** Salvar as durações em um navegador, abrir a mesma conta em outro e verificar os valores usados pelo timer. Alterar uma duração deve preservar as demais. Trocar de conta deve carregar os ajustes da nova conta.

## 4. Importar tarefas criadas como visitante

Após identificar a conta, verificar as tarefas locais, mostrar a prévia e oferecer importar ou adiar. Em caso de confirmação, usar `tasksApi.sync`: ele converte o ID local em `clientId` e a data de criação em ISO. A API identifica duplicatas por conta e `clientId`. Guardar o estado da importação por conta e conjunto de IDs para que novas tarefas locais possam ser oferecidas depois. [Cliente existente](https://github.com/paulolobo7/routines/blob/1a3eb2f/src/lib/api.ts) · [Persistência](../src/modules/tasks/tasks.repository.ts)

Exemplo de corpo para `POST /tasks/sync`:

```json
{"tasks":[{"clientId":"1732890000000","title":"Revisar a semana","pomodorosNeeded":2,"pomodorosCompleted":1,"timeSpentMinutes":25,"completed":false}]}
```

Validar a prévia contra os limites da API: título de 1 a 200 caracteres após trim, ID local de 1 a 64, 1 a 12 pomodoros planejados e concluídos entre zero e o planejado. Cada pedido aceita até 500 tarefas e 512 KiB. Dividir lotes maiores preservando os IDs. A resposta 200 traz `data.created`, `data.skipped` e `data.tasks` referentes ao lote. Após o último lote, chamar `GET /tasks` para incluir também as tarefas que a conta já tinha. Para preservar uma tarefa ativa, usar a correspondência entre `clientId` e `id` devolvida pela API antes da conversão do cliente, que hoje descarta `clientId`. [Schema](../src/modules/tasks/tasks.schema.ts) · [Rotas e limite do corpo](../src/modules/tasks/tasks.routes.ts)

**Aceite.** Adiar mantém os dados de visitante. Uma falha no segundo lote permite retomar com os mesmos IDs, preservando as tarefas locais até a confirmação. Repetir a importação deve contabilizar duplicatas em `skipped` e manter uma única cópia de cada tarefa na conta.

## Publicação do painel reestruturado

Na [revisão d2fa8c9 do frontend](https://github.com/paulolobo7/routines/tree/d2fa8c9), o painel já consulta as estatísticas da conta, processa a fila por UUID, sincroniza as durações e oferece a importação das tarefas locais. O envio do horário depende da versão da API disponível no ambiente.

1. Publicar primeiro a API com o limite de pomodoros e o campo opcional `completedAt`. O banco já possui a coluna. Clientes anteriores continuam usando a hora de recebimento.
2. Verificar na API publicada que `POST /sessions` em `/docs` inclui o campo opcional. No ambiente de homologação, registrar um ciclo autenticado com horário conhecido, conferir o instante devolvido em UTC e reenviar o UUID para confirmar o 409.
3. No frontend, acrescentar `completedAt?: string` a `SessionInput` e encaminhar o instante da fila no hook `useSessionSync` quando a hora real for conhecida. A conversão de filas legadas em `readQueue` hoje preenche esse valor com a hora de leitura. Preservar a ausência do horário nesses registros antigos.
4. Validar pelo navegador o foco após a meia-noite, a troca de contas, as preferências em outro dispositivo e a importação repetida. Os critérios por fluxo estão nas seções acima.
