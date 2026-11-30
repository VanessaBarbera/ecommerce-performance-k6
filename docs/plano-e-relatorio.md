# Plano de testes e relatório

## Questão de pesquisa

Em quais taxas de chegada surgem mudanças relevantes de latência ou de disponibilidade na API de e-commerce?

## Hipóteses derivadas do código

A API aplica os perfis sobre todas as requisições recebidas no último segundo. As taxas abaixo descrevem a configuração do laboratório.

| Rota | Hipótese |
| --- | --- |
| GET /products | Atraso programado de 50, 200, 800 e 2.500 ms nas faixas até 30, até 60, até 100 e acima de 100 req/s. |
| GET /search/products | Atraso programado sobe de 50 para 2.000 ms acima de 60 req/s. |
| GET /orders | Chance de HTTP 503 de 0%, 15%, 30% e 80% nas mesmas faixas de listagem de produtos. |
| POST /orders | Chance de HTTP 503 sobe de 0% para 90% acima de 10 req/s globais. |

## Método

1. Execute o smoke com a API recém-iniciada.
2. Execute cada combinação de perfil e taxa separadamente por 30 segundos, com a API reiniciada. Faça três repetições para a entrega, registrando data, hardware, versões e revisão da API.
3. Extraia p90, p95 e p99 de `http_req_duration{name:PERFIL}`, a fração de falhas de `http_req_failed{name:PERFIL}` e a fração de HTTP 503 de `target_http_503`. Calcule a taxa efetiva de chamadas à rota durante a janela de injeção dividindo `target_requests.count` pela duração configurada. Registre também `target_requests.rate`, a vazão média do resumo do k6, que inclui a preparação e o tempo de conclusão das requisições, e a taxa global de `http_reqs`, que inclui preparação e chamadas auxiliares.
4. Confira `dropped_iterations`, a contagem de chamadas à rota alvo e o threshold de falhas inesperadas. Investigue rodada inválida antes de interpretar os percentis.
5. Compare as repetições com o baseline e identifique a primeira taxa testada em que houve degradação. Para estimar melhor o ponto de transição, execute taxas intermediárias. A janela móvel pode observar picos diferentes da taxa nominal.

No checkout, cada usuário virtual usa seu próprio carrinho. Um produto de teste com estoque suficiente é criado antes da carga. Esses controles reduzem interferências por carrinho compartilhado e esgotamento de estoque. A preparação aguarda dois segundos antes de iniciar a carga autenticada para que seus pedidos fiquem fora da janela móvel da API.

## Registro das rodadas

| Perfil | Taxa planejada | Duração | Throughput da rota | p90 | p95 | p99 | Falhas HTTP | HTTP 503 | Descartes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| | | | | | | | | | |

## Limitações

A API usa dados em memória e degradação induzida. O k6 e o servidor executam na mesma máquina. As medições caracterizam este laboratório e dependem dos recursos disponíveis.


## Execução piloto em 30/11/2026

Uma rodada de 5 segundos por combinação, com o servidor reiniciado entre rodadas.
Ambiente Linux x86-64 com 3 processadores disponíveis, Node.js 24.22.3 e k6 1.5.0.
API na revisão `2aa7a155eaf4d2de665940fcfa5a9d8cfc5e3119`.
O smoke concluiu os dois checks e fez sete requisições sem falhas.
Os [resumos JSON](../results/piloto/) permitem conferir as métricas de cada rodada.
A vazão da tabela usa a duração total medida pelo k6, incluindo a preparação e a conclusão das últimas requisições.

| Perfil | Taxa nominal | Chamadas alvo | Vazão alvo (req/s) | p90 (ms) | p95 (ms) | p99 (ms) | Falhas HTTP | HTTP 503 | Descartes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| products | 10 | 51 | 10.1 | 51.9 | 52.5 | 54.1 | 0.0% | 0.0% | 0 |
| products | 45 | 225 | 43.4 | 201.2 | 201.4 | 206.8 | 0.0% | 0.0% | 0 |
| products | 80 | 401 | 69.1 | 801.1 | 801.4 | 801.7 | 0.0% | 0.0% | 0 |
| products | 120 | 600 | 80.0 | 2501.1 | 2501.3 | 2501.8 | 0.0% | 0.0% | 0 |
| search | 10 | 51 | 10.1 | 52.3 | 53.1 | 55.0 | 0.0% | 0.0% | 0 |
| search | 45 | 226 | 44.7 | 52.0 | 52.2 | 56.2 | 0.0% | 0.0% | 0 |
| search | 80 | 401 | 57.2 | 2001.9 | 2002.1 | 2003.2 | 0.0% | 0.0% | 0 |
| search | 120 | 601 | 85.8 | 2001.9 | 2002.2 | 2005.1 | 0.0% | 0.0% | 0 |
| orders | 10 | 51 | 7.2 | 52.1 | 53.1 | 54.2 | 0.0% | 0.0% | 0 |
| orders | 45 | 226 | 32.0 | 51.5 | 51.8 | 55.2 | 15.0% | 15.0% | 0 |
| orders | 80 | 401 | 56.7 | 51.3 | 51.5 | 57.4 | 22.9% | 22.9% | 0 |
| orders | 120 | 601 | 84.7 | 51.3 | 51.5 | 54.1 | 69.9% | 69.9% | 0 |
| checkout | 2 | 11 | 1.5 | 51.3 | 51.4 | 51.5 | 0.0% | 0.0% | 0 |
| checkout | 5 | 26 | 3.5 | 51.4 | 51.5 | 51.8 | 76.9% | 76.9% | 0 |
| checkout | 10 | 50 | 6.7 | 51.6 | 52.7 | 54.0 | 92.0% | 92.0% | 0 |
| checkout | 20 | 101 | 12.8 | 51.4 | 51.6 | 52.3 | 90.1% | 90.1% | 0 |

### Interpretação preliminar

Na listagem de produtos, o p95 subiu em cada degrau, de 52,5 ms a 10 req/s para 2.501,3 ms a 120 req/s. Na busca, a primeira alta observada ocorreu entre 45 e 80 req/s, com p95 próximo de 2.002 ms a partir da segunda taxa. Na listagem de pedidos, os HTTP 503 começaram a aparecer a 45 req/s e chegaram a 69,9% a 120 req/s. No checkout, os HTTP 503 saltaram de 0% a 2 jornadas/s para 76,9% a 5 jornadas/s. Nessa segunda configuração, as três chamadas por jornada geram cerca de 15 req/s globais.

A janela móvel começa vazia. Em rodadas de cinco segundos, o primeiro segundo pesa na proporção total de falhas. As repetições de 30 segundos e os testes com taxas intermediárias vão permitir estimar os pontos de transição com mais precisão.

## Cenário principal em modelo fechado

Validação local em 30/11/2026 com k6 1.5.0, pico de 5 usuários virtuais, think time de 1 segundo e estágios de 10, 20 e 10 segundos. Foram concluídas 50 jornadas, com 150 checks aprovados, zero falhas HTTP e todos os thresholds satisfeitos. O p95 da soma das três latências por jornada foi de 157,6 ms. [Resumo completo](../results/entrega/modelo-fechado.json)

| Rota | p95 observado | Limite adotado |
| --- | ---: | ---: |
| GET /products | 51,5 ms | 400 ms |
| GET /search/products | 54,8 ms | 400 ms |
| GET /orders | 51,7 ms | 400 ms |

Os cinco usuários e as pausas produziram carga suficiente para validar o fluxo e os critérios funcionais. As rodadas de bônus a 80 req/s isolam as duas rotas que violam o limite sob carga maior. [Listagem de produtos](../results/entrega/bonus-products.json) · [Busca](../results/entrega/bonus-search.json)
