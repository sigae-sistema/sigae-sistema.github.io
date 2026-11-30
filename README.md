# SIGAE WEB — Sistema Inteligente de Gerenciamento de Atendimentos de Emergência

## Integrantes do grupo

- Gabriel Luiz da Silva Custódio
- Felipe Alves de Pinho Cruz
- Vinicius Pimentel de Souza
- Matheus Rodrigues da Silva Neves

**Instituição:** Universidade de Vassouras  
**Curso:** Engenharia de Software  
**Disciplina:** Estrutura de Dados Avançados  
**Professor:** Márcio Garrido

**Sistema online:** https://sigae-sistema.github.io/

Projeto acadêmico da disciplina **Estrutura de Dados Avançados — Engenharia de Software**. A aplicação simula cadastro, classificação de risco, fila prioritária e distribuição de pacientes entre médicos.

> **Aviso:** o SIGAE é exclusivamente acadêmico. Use somente dados fictícios. Não é um sistema clínico e não deve ser usado em atendimentos reais, diagnóstico ou decisão médica.

## 1. Requisitos

- Node.js 18 ou superior (para iniciar o servidor local e executar os testes).
- Visual Studio Code (recomendado).
- Navegador atualizado.

Não é necessário instalar dependências externas. O projeto usa JavaScript puro (ES Modules), HTML5, CSS3 e módulos nativos do Node.js.

## 2. Como executar no VS Code

1. Extraia a pasta `SIGAE-WEB`.
2. No VS Code, escolha **Arquivo > Abrir Pasta** e selecione `SIGAE-WEB`.
3. Abra **Terminal > Novo Terminal**.
4. Execute `npm start`.
5. Acesse `http://localhost:4173` no navegador.
6. Para encerrar, pressione `Ctrl + C` no terminal.

No Windows, também é possível dar dois cliques em `INICIAR-SIGAE.bat`.

Não abra `index.html` diretamente com `file://`: os módulos JavaScript precisam ser servidos por HTTP local.

## 3. Como executar os testes

No terminal, dentro da pasta do projeto:

```bash
npm test
```

Os testes utilizam `node:test` e `node:assert`, sem dependências externas. A versão 1.5.0 possui **41 testes automatizados**, cobrindo estruturas, regras de negócio, exportação CSV e cenários extremos.

## 4. Fluxo completo simulado de UPA

O percurso foi separado em etapas para reproduzir o processo operacional solicitado: **Recepção → Classificação de risco → Fila de espera → Painel de chamadas → Consultório → Histórico**.

1. **Recepção:** registra nome, protocolo/observação opcional e horário de chegada. O paciente fica em `AGUARDANDO_TRIAGEM`, ainda sem risco.
2. **Triagem:** o profissional atribui um dos cinco níveis didáticos. Só depois da classificação o paciente entra no Heap de prioridade.
3. **Fila:** mantém prioridade por risco, horário de chegada e ID.
4. **Chamada:** ao clicar em Chamar próximo paciente, se existe médico/consultório livre, o sistema atribui o paciente prioritário ao médico elegível e exibe nome, protocolo, médico e consultório no painel ao vivo.
5. **Entrada no consultório:** a equipe confirma a entrada; esse momento registra o início efetivo da consulta e inicia o cronômetro.
6. **Finalização:** concluir ou cancelar libera o consultório, atualiza o histórico e permite uma nova chamada manual. Uma chamada ainda não iniciada pode ser desfeita; o paciente retorna à fila e a chamada fica preservada como desfeita, sem contar como consulta concluída.

Cada médico possui um consultório. Se o campo ficar vazio, o sistema atribui automaticamente `Consultório 01`, `Consultório 02` etc. Os nomes dos consultórios podem ser personalizados, sem duplicação.

A tela de chamadas e a tela de consultórios atualizam a cada segundo. Outras abas do mesmo navegador são recarregadas quando o armazenamento local muda. Isso não equivale a sincronização multiusuário entre computadores: os dados continuam restritos ao navegador/perfil local.

## 5. Funcionalidades implementadas

- Painel com totais de pacientes aguardando, em atendimento, concluídos e cancelados.
- Painel com médicos disponíveis, ocupados e indisponíveis.
- Recepção com ID/protocolo automático, nome e horário de chegada; a classificação é realizada separadamente na triagem.
- Triagem com cinco níveis didáticos: 1 Emergência; 2 Muito urgente; 3 Urgente; 4 Pouco urgente; 5 Não urgente.
- Reclassificação de paciente que ainda aguarda, atualizando sua posição no heap sem duplicar cadastro.
- Cancelamento de paciente aguardando, preservando o registro e removendo-o da fila prioritária.
- Cadastro de médicos com ID automático, nome e registro profissional fictício único.
- Alteração de disponibilidade, bloqueada enquanto o médico possui consulta em andamento.
- Distribuição automática: quando há paciente triado aguardando e médico disponível, ao solicitar a chamada, o sistema seleciona o paciente prioritário, atribui médico e consultório e publica a chamada no painel.
- Após a conclusão/cancelamento, o operador pode chamar o próximo paciente da fila.
- A fila é reavaliada ao cadastrar paciente/médico, disponibilizar médico, reclassificar paciente e ao restaurar o sistema.
- Painel de chamadas com paciente, protocolo, médico e consultório; confirmação da entrada na sala e cronômetro iniciado nesse momento.
- Mapa de consultórios com ocupação em tempo real e atendimentos simultâneos quando há mais de um médico disponível.
- Conclusão e cancelamento de consultas; somente conclusão incrementa o contador do médico.
- Histórico pesquisável por ID de consulta, paciente ou médico, com filtros por médico, situação e data, além de exportação CSV compatível com Excel.
- Duração dos atendimentos concluídos e cronômetro ao vivo dos atendimentos em andamento.
- Painel de movimentações recentes, derivado dos registros persistidos.
- Lista de pacientes em ordem cronológica de chegada e busca por ID/nome.
- Resumo de consultas por médico.
- Confirmação de operações críticas e mensagens de validação.
- Persistência local por `localStorage`.

## 6. Estruturas de dados implementadas

As estruturas centrais são implementadas manualmente em `js/structures.js`. Não são substituídas por `Map`, `Set`, `dict`, `heapq` ou bibliotecas prontas.

### 6.1 Tabela Hash — pacientes e médicos

- Colisão: encadeamento separado (listas de entradas nos buckets).
- Fator de carga máximo: 0,75; ao ultrapassar, a capacidade dobra e os elementos são redistribuídos.
- Operações: `set`, `get`, `has`, `delete`, `values`.
- Uso: localizar paciente/médico pelo ID e manter índice auxiliar dos nós da árvore AVL e posições dos heaps.

### 6.2 Árvore AVL — ordem de chegada

- Cada nó possui `left`, `right` e `height`, mantendo fator de balanceamento entre `-1`, `0` e `+1` via rotações simples e duplas.
- Um índice hash auxiliar associa ID ao nó, permitindo consulta por ID em $O(1)$ médio e remoção balanceada em $O(\log n)$.
- Uso: manter a ordem cronológica por horário de chegada e ID e exibir os pacientes por chegada via percurso em-ordem (`toArray`), independentemente da prioridade.

### 6.3 Heap Binário de Mínimo — prioridade dos pacientes

Comparador lexicográfico:

1. Menor número de risco (1 é mais urgente que 2, ..., 5).
2. Menor timestamp de chegada.
3. Menor ID.

O heap mantém uma tabela de posições por ID, permitindo atualizar ou remover um paciente específico após reclassificação/cancelamento.

### 6.4 Heap Binário de Mínimo — médicos disponíveis

Comparador lexicográfico:

1. Menor quantidade de consultas concluídas.
2. Menor timestamp da última atribuição (o médico que recebeu paciente há mais tempo vem primeiro; valor zero indica que nunca recebeu).
3. Menor ID.

Médicos ocupados, reservados ou indisponíveis não permanecem neste heap.

## 7. Regras de negócio e consistência

- A prioridade clínica sempre prevalece sobre a ordem de chegada.
- Empates de risco são resolvidos por chegada e depois ID.
- A falta de médico disponível é verificada antes de retirar paciente da fila.
- Um médico não pode ter duas consultas simultâneas.
- O médico em atendimento não pode ter sua disponibilidade alterada.
- Ao concluir ou cancelar consulta, médico e paciente são atualizados e o médico volta ao heap se estiver disponível.
- Apenas `CONCLUÍDO` incrementa `completedCount`; cancelamento não incrementa.
- Reclassificação é permitida apenas para paciente aguardando.
- Os registros de pacientes e consultas são preservados após cancelamento.
- `validateConsistency()` verifica vínculos entre pacientes, árvore AVL cronológica, heaps, médicos, consultas e contadores de conclusão.

## 8. Persistência e limitações

Os dados são armazenados no `localStorage` do navegador. Isso significa:

- Os dados permanecem no mesmo navegador/perfil após fechar e reabrir.
- Não existe sincronização entre computadores ou navegadores.
- Não existe login, controle de acesso, servidor de aplicação multiusuário ou banco de dados central.
- Limpar os dados do navegador pode apagar os registros.

O cronômetro é calculado a partir do horário de início registrado, portanto continua coerente após atualizar ou reabrir a página. A persistência local é adequada para demonstração individual. O enunciado não especifica banco de dados ou sincronização; a equipe deve confirmar com o professor se a demonstração local atende à forma de entrega desejada.

## 9. Estrutura de diretórios

```text
SIGAE-WEB/
├── index.html
├── package.json
├── server.js
├── INICIAR-SIGAE.bat
├── README.md
├── RELATORIO_TECNICO.md
├── evidencias/
│   ├── LEIA-ME.txt
│   └── resultado-testes.txt
├── css/
│   └── style.css
├── js/
│   ├── app.js
│   ├── reports.js
│   ├── structures.js
│   └── system.js
└── tests/
    ├── reports.test.js
    ├── structures.test.js
    └── system.test.js
```

## 10. Roteiro manual de demonstração

1. Cadastre pelo menos três médicos com registros fictícios diferentes.
2. Cadastre pacientes fora da ordem de risco: por exemplo, primeiro risco 5, depois risco 2 e por fim risco 1.
3. Abra a fila e demonstre que o risco 1 aparece primeiro.
4. Cadastre dois pacientes com mesmo risco e demonstre o desempate por chegada/ID.
5. Reclassifique um paciente aguardando e confirme que ele muda de posição sem duplicar.
6. Chame dois pacientes com dois médicos disponíveis: os médicos devem ficar ocupados em consultas diferentes.
7. Tente chamar outro paciente sem médico disponível: o sistema deve informar que ele continua na fila.
8. Conclua uma consulta e demonstre o incremento do contador do médico.
9. Cancele outra consulta e demonstre que o contador não aumenta.
10. Tente alterar a disponibilidade de um médico ocupado: a operação deve ser bloqueada.
11. Pesquise o histórico por ID de paciente/consulta/médico e teste a exportação CSV.
12. Confira o resumo por médico, o painel de estados, o cronômetro ao vivo e os filtros do histórico.
13. Execute `npm test` e apresente a saída dos testes.

