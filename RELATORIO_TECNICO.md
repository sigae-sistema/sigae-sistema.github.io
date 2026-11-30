# Relatório técnico — Decisões arquiteturais e análise de complexidade (SIGAE WEB)

## 1. Objetivo

O SIGAE WEB é uma simulação acadêmica de gerenciamento de atendimentos de emergência. Seu objetivo é organizar pacientes por classificação de risco, registrar sua ordem de chegada e atribuir automaticamente o médico disponível mais adequado segundo a regra de menor carga concluída definida no enunciado.

O sistema utiliza dados fictícios e não possui finalidade assistencial ou clínica.

## 2. Decisões arquiteturais

A aplicação foi dividida em camadas com responsabilidades bem definidas:

- **Interface (`index.html`, `css/style.css`, `js/app.js`):** apresenta formulários, tabelas, painel, mensagens e confirmações.
- **Regras de negócio (`js/system.js`):** valida cadastros, controla estados, chama pacientes, distribui médicos, finaliza consultas e mantém consistência.
- **Estruturas de dados (`js/structures.js`):** implementa manualmente Hash Table, Árvore AVL e Heap Binário.
- **Exportação de relatórios (`js/reports.js`):** gera arquivos CSV compatíveis com Excel com proteção contra injeção de fórmulas.

A separação evita concentrar interface e regras de negócio no mesmo arquivo e facilita testes isolados.

## 3. Estruturas selecionadas e justificativas

### 3.1 Busca por identificador: Tabela Hash

**Escolha:** Tabela Hash com encadeamento separado e redimensionamento quando o fator de carga ultrapassa 0,75.

**Justificativa:** pacientes e médicos são consultados principalmente por ID. A tabela hash oferece busca, inserção e remoção em O(1) médio, sendo adequada a consultas frequentes por chave.

**Alternativa descartada — busca linear em vetor/lista:** seria simples, mas exigiria O(n) no pior caso para localizar um ID. Para uma coleção crescente de pacientes e médicos, a tabela hash é mais adequada.

**Alternativa descartada — Árvore Binária de Busca (ABB) sem balanceamento:** pode degradar para O(n) quando os IDs são inseridos em sequência crescente.

**Colisões:** duas chaves podem produzir o mesmo índice. O encadeamento separado armazena múltiplas entradas no mesmo bucket. Ao exceder o fator de carga 0,75, a capacidade dobra e as entradas são redistribuídas.

### 3.2 Ordem de chegada: Árvore AVL

**Escolha:** Árvore AVL com índice hash auxiliar de ID para nó.

**Justificativa:** a estrutura mantém os registros ordenados por horário de chegada e ID (`insert`), garantindo altura logarítmica O(log n) por meio de rotações simples e duplas mesmo quando os pacientes chegam em ordem estritamente crescente. O percurso em-ordem (`toArray`) devolve todos os pacientes em ordem cronológica em O(n), e a remoção balanceada ocorre em O(log n).

**Alternativa descartada — Árvore Binária de Busca (ABB) simples:** como os horários de chegada e IDs crescem sequencialmente, uma ABB sem balanceamento degeneraria em uma lista linear com altura O(n).

**Alternativa descartada — vetor/array ordenado:** inserir registros fora de ordem cronológica ou remover elementos intermediários exigiria deslocamentos em O(n).

### 3.3 Prioridade clínica: Heap Binário de Mínimo

**Escolha:** Heap Binário de Mínimo com comparador composto e índice de posições por ID.

**Critérios de ordenação:** (1) menor nível numérico de risco; (2) menor horário de chegada; (3) menor ID.

**Justificativa:** o sistema precisa obter repetidamente o paciente prioritário. A raiz do heap fornece esse elemento em O(1), e inserir/remover a raiz custa O(log n). A tabela de posições permite localizar um paciente específico para reclassificação ou cancelamento em O(1) médio, seguido da reorganização O(log n).

**Alternativa descartada — fila comum:** respeitaria chegada, mas não colocaria automaticamente um paciente mais urgente à frente de pacientes menos urgentes.

**Alternativa descartada — ordenação completa a cada chamada:** ordenar todos os pacientes a cada operação teria custo O(n log n), enquanto o heap mantém a prioridade incrementalmente.

### 3.4 Distribuição de médicos: Heap Binário de Mínimo

**Escolha:** segundo Heap Binário de Mínimo, independente do heap de pacientes.

**Critérios de ordenação:** (1) menor número de consultas concluídas; (2) menor timestamp da última atribuição, que representa maior tempo sem receber paciente; (3) menor ID.

**Justificativa:** o sistema precisa selecionar repetidamente o médico elegível com menor carga. O heap permite consulta da melhor opção em O(1) e remoção/inserção em O(log m). Médicos ocupados, reservados ou indisponíveis são removidos do heap e só retornam quando ficam disponíveis.

**Alternativa descartada — percorrer todos os médicos:** escolher o menor contador por varredura custa O(m) por chamada. O heap reduz a seleção a O(1) na raiz e a manutenção a O(log m).

## 4. Comparação resumida das alternativas

| Necessidade | Estrutura escolhida | Alternativas consideradas | Motivo da escolha e alternativas descartadas |
|---|---|---|---|
| Busca por ID | Hash Table | Árvore Binária de Busca (ABB), AVL e Rubro-Negra | Hash oferece O(1) médio para busca/inserção/remoção. ABB pode degradar para O(n) com entradas ordenadas. AVL e Rubro-Negra garantem O(log n), mas mantêm ordenação que não é necessária para consulta direta por ID. |
| Ordem de chegada | Árvore AVL + índice Hash | ABB simples, array ordenado, Rubro-Negra | AVL garante inserção e remoção em O(log n) sem degenerar com chegadas sequenciais e fornece percurso cronológico em-ordem em O(n). ABB simples degenera para O(n); array exige deslocamentos O(n). |
| Prioridade dos pacientes | Heap Binário de Mínimo | Fila FIFO, array ordenado, AVL/Rubro-Negra | Heap consulta o próximo em O(1), insere/remove em O(log n) e atende bem ao padrão de repetidas chamadas prioritárias. FIFO ignora gravidade; array ordenado pode exigir O(n) para inserir; árvores balanceadas também funcionariam em O(log n), mas têm manutenção mais complexa para a operação central de obter o mínimo. |
| Médico elegível | Heap Binário de Mínimo | Varredura linear, AVL/Rubro-Negra | Heap fornece candidato na raiz e atualização O(log m). Varredura linear custa O(m) por chamada; árvore balanceada seria alternativa válida, porém o heap atende diretamente ao acesso repetido ao menor elemento. |

A Árvore AVL foi adotada especificamente para manter o histórico ordenado por chegada sem degeneração, enquanto Hash Table e Heap Binário atendem às operações predominantes de consulta direta por ID e extração repetida do elemento prioritário.

## 5. Análise de complexidade

Considere `n` pacientes e `m` médicos.

| Estrutura/operação | Complexidade média/esperada | Pior caso | Observação |
|---|---:|---:|---|
| Hash Table — busca/inserção/remoção | O(1) | O(n) | Pior caso se muitas chaves colidirem no mesmo bucket |
| Hash Table — redimensionamento | O(n) | O(n) | Ocorre ocasionalmente; inserção é O(1) amortizado sob distribuição adequada |
| Árvore AVL — inserir (`insert`) | O(log n) | O(log n) | Mantém altura balanceada com rotações simples/duplas |
| Árvore AVL — remover por ID (`removeById`) | O(log n) | O(log n) | Localiza via índice hash e rebalanceia até a raiz |
| Árvore AVL — percurso em-ordem (`toArray`) | O(n) | O(n) | Visita todos os nós em ordem cronológica |
| Árvore AVL — localizar ID via índice hash | O(1) médio | O(n) | Depende da Hash Table auxiliar |
| Heap — consultar raiz | O(1) | O(1) | Não modifica a estrutura |
| Heap — inserir | O(log n) | O(log n) | Sobe pela árvore |
| Heap — remover raiz | O(log n) | O(log n) | Desce pela árvore |
| Heap — atualizar/remover por ID | O(log n) médio | O(n) em cenário de colisão do índice | A localização usa tabela hash auxiliar e a reorganização do heap custa O(log n) |
| Heap — listar ordenado (`toArraySorted`) | O(n log n) | O(n log n) | Copia o heap e extrai elementos via `pop()` apenas para exibição da fila na tela |
| Distribuição de médico | O(1) para consultar candidato | O(1) | A remoção do heap custa O(log m) |

**Observação importante:** a complexidade das operações indexadas por ID depende do desempenho médio da tabela hash auxiliar. Em cenário extremo de colisões, a busca no índice pode chegar a O(n) ou O(m).

## 6. Regras de negócio implementadas

1. Na recepção, cada paciente recebe ID sequencial e timestamp de chegada. A classificação de risco de 1 a 5 é registrada separadamente na etapa de triagem.
2. Risco 1 é o mais prioritário e risco 5 o menos prioritário.
3. Empate de risco é resolvido pelo menor timestamp de chegada; persistindo empate, menor ID.
4. Reclassificação é permitida somente enquanto o paciente aguarda e atualiza a posição no heap sem criar outro paciente.
5. Cada médico possui ID, nome, registro fictício, situação operacional e contador de consultas concluídas.
6. A chamada escolhe primeiro o paciente prioritário e depois o médico disponível com menor contador de consultas concluídas.
7. Empate entre médicos é resolvido pela atribuição mais antiga; persistindo empate, menor ID.
8. Médico ocupado ou reservado não pode receber outra consulta nem ter sua disponibilidade alterada.
9. Apenas consulta concluída incrementa o contador. Cancelamento ou desfazimento não incrementa.
10. Se não houver médico disponível, a chamada é recusada antes de retirar o paciente da fila.
11. Registros cancelados permanecem armazenados para consulta e auditoria acadêmica.

## 7. Interface e acompanhamento dos atendimentos

A interface apresenta telas separadas de recepção, triagem, fila prioritária, painel de chamadas, consultórios, equipe médica e histórico. O painel de chamadas mostra paciente, protocolo, médico e consultório atribuído. A equipe confirma a entrada no consultório para registrar o início efetivo e ativar o cronômetro. O histórico apresenta duração do atendimento, exportação CSV e filtros por médico, situação, data e pesquisa por IDs/nomes. As cores seguem o significado operacional: amarelo para aguardando, azul para em atendimento, verde para concluído/disponível e vermelho para cancelado.

## 8. Consistência dos dados

O sistema mantém estruturas redundantes para atender diferentes operações. Por isso, cada operação atualiza simultaneamente o registro principal e os índices envolvidos. O método `validateConsistency()` (que utiliza conjuntos auxiliares `Set` nativos exclusivamente como recurso de verificação na rotina de auditoria e testes, sem substituir as estruturas principais do sistema) verifica:

- todo paciente com status aguardando está no heap de prioridade;
- paciente que não aguarda não permanece no heap;
- consulta ativa possui médico vinculado e reservado/ocupado;
- um médico não aparece em mais de uma consulta ativa;
- médico disponível está no heap de médicos;
- médico reservado, ocupado ou indisponível não está no heap de médicos.

O método é utilizado nos testes automatizados e pode ser chamado durante a defesa.

## 9. Testes executáveis

Os testes estão em `tests/structures.test.js`, `tests/system.test.js` e `tests/reports.test.js`. São executados com `npm test` e cobrem:

- colisões, redimensionamento, atualização e remoção na Hash Table;
- balanceamento, altura logarítmica e remoção em diferentes casos na Árvore AVL;
- ordenação, atualização, remoção e IDs duplicados no heap;
- prioridade de pacientes e desempates;
- ausência de médico disponível;
- atendimentos simultâneos com médicos distintos;
- bloqueio de médico ocupado/reservado;
- conclusão, cancelamento e desfazimento de chamada;
- reclassificação sem duplicação;
- distribuição por carga, tempo sem atribuição e ID;
- registro profissional duplicado;
- busca, resumo por médico e exportação CSV;
- consistência entre os registros e as estruturas.

Na revisão da versão 1.5.0, `npm test` foi executado e retornou **41 testes aprovados, 0 falhas** (evidência salva em `evidencias/resultado-testes.txt`). A equipe deve executar novamente no computador de apresentação e guardar uma captura de tela como evidência.

## 10. Limitações

A versão atual usa `localStorage`, portanto os dados ficam no navegador e não são compartilhados entre computadores. Não há autenticação, backend multiusuário ou banco de dados remoto. A aplicação é uma simulação local para fins acadêmicos. O enunciado pede aplicação executável pelo navegador, mas não especifica explicitamente uma infraestrutura de servidor ou persistência central; recomenda-se confirmar com o professor se a execução local atende ao formato de demonstração esperado.

## 11. Fluxo operacional em etapas (versão 1.5.0)

A interface foi reorganizada para representar o fluxo didático de uma UPA: **Recepção → Classificação de risco → Fila de espera → Painel de chamadas → Consultório → Histórico**. Essa separação não substitui protocolos assistenciais reais; é uma modelagem de estados para a atividade acadêmica.

- Na **Recepção**, `registerAtReception()` cria o ID e registra o horário de chegada. O paciente recebe o estado `AGUARDANDO_TRIAGEM` e ainda não possui risco nem entra no heap de prioridade.
- Na **Triagem**, `triagePatient()` valida o nível didático de 1 a 5, registra o momento da classificação, altera o estado para `AGUARDANDO` e insere o mesmo registro no Heap Binário de pacientes.
- Na **Fila**, o comparador mantém risco, chegada e ID como critérios de prioridade. A reclassificação atualiza o elemento no heap sem criar novo paciente.
- Na **Chamada**, `callNext()` escolhe o paciente prioritário e o médico disponível segundo a carga, última atribuição e ID. Cada médico tem um consultório associado. O painel público/operacional exibe nome fictício, protocolo, profissional e consultório.
- A chamada reserva médico e consultório. O paciente fica `CHAMADO` e o médico `RESERVADO`, com vínculo ativo, até a equipe confirmar a entrada. `confirmRoomEntry()` registra o horário de início efetivo e muda a chamada para `EM_CONSULTORIO`.
- Antes da entrada, `undoCall()` desfaz a chamada, libera o médico/consultório e devolve o paciente ao heap. O paciente volta imediatamente a ser elegível conforme a prioridade; a próxima chamada depende do operador.
- Ao concluir/cancelar, `finishConsultation()` registra o encerramento, libera o consultório e atualiza o contador somente quando a situação é `CONCLUÍDO`.

Os painéis são atualizados após as ações e a cada segundo para relógios/cronômetros. O evento `storage` atualiza outras abas do mesmo navegador. Como o projeto continua utilizando `localStorage`, isso não é sincronização multiusuário entre computadores e não deve ser apresentado como sistema hospitalar de produção.

O enunciado estabelece prioridade relativa, mas não define tempos máximos de espera por classificação. Portanto, o SIGAE chama por solicitação do operador quando existe um consultório disponível, sempre respeitando a ordem do heap, sem inventar prazos clínicos.

## 12. Conclusão

A arquitetura combina estruturas com responsabilidades distintas: Hash Table para acesso por ID, Árvore AVL para ordem cronológica balanceada e dois Heaps Binários para seleção prioritária de pacientes e distribuição de médicos. A separação permite atender às operações predominantes do sistema, explicitar os custos assintóticos e testar as regras de consistência.