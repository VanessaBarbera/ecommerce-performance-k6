# Análise de desempenho de uma API REST de e-commerce com Grafana k6

Trabalho de conclusão da disciplina de Testes de Performance do PGATS 2026.1, com um cenário obrigatório de modelo fechado e quatro experimentos adicionais na [API didática do professor](https://github.com/tiagotaq/ecommerce_performance_lab_api). O objetivo é medir a partir de qual carga a latência sobe e quando a API passa a retornar falhas.

## Execução local

Requisitos: Git, Node.js 22 ou superior, npm e Grafana k6 1.5.0. Na raiz deste projeto, prepare a API na mesma revisão usada na integração contínua.

```bash
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git lab-api
git -C lab-api checkout 2aa7a155eaf4d2de665940fcfa5a9d8cfc5e3119
npm --prefix lab-api ci
npm --prefix lab-api start
```

Em outro terminal, execute o cenário principal a partir da raiz do projeto.

```bash
k6 run --summary-export=results/modelo-fechado.json performance/closed.js
```

O cenário sobe de 0 a 5 usuários virtuais em 10 segundos, mantém 5 usuários por 20 segundos e volta a 0 em 10 segundos. Cada usuário percorre a listagem de produtos, a busca e o histórico autenticado de pedidos. Um histórico vazio é válido para as contas recém-criadas.

Para alterar o comportamento, informe `VUS` (de 1 a 100) e `THINK_TIME` (segundos). `BASE_URL` sobrescreve o endereço local padrão. O comando abaixo usa 3 usuários no pico e uma pausa de 1,5 segundo.

```bash
k6 run -e VUS=3 -e THINK_TIME=1.5 performance/closed.js
```

Também há um smoke que autentica, consulta o catálogo, cria um pedido e verifica se ele aparece na listagem.

```bash
k6 run performance/smoke.js
```

## Requisitos do enunciado

| Conceito | Aplicação no cenário principal |
| --- | --- |
| Ramp-up e ramp-down | Os `stages` sobem a quantidade de usuários, sustentam o pico e reduzem a carga a zero. |
| Think time | `sleep(THINK_TIME)` simula a pausa do usuário entre ações e após a consulta de pedidos. |
| Checks | Validam HTTP 200, produtos na listagem, correspondência do termo buscado e o formato da lista de pedidos. |
| Thresholds | Aplicam p95 de até 400 ms por rota, zero falhas HTTP e 100% de checks e jornadas bem-sucedidas. A execução exige pelo menos uma iteração concluída. |
| Geração dinâmica de dados | Cada cadastro usa e-mail único composto por timestamp, parte aleatória e índice do usuário virtual. |
| Reaproveitamento de resposta | O JWT retornado no login é usado no cabeçalho `Authorization` de `GET /orders`. |
| Variáveis de ambiente | `BASE_URL`, `VUS` e `THINK_TIME` configuram o endereço local, o pico de usuários e as pausas. |
| Massa externa e SharedArray | O `SharedArray` carrega [termos de busca](performance/data/search-terms.json) de um JSON. O índice do usuário e da iteração alterna os termos. |
| Setup | `setup()` verifica a disponibilidade, cadastra e autentica uma conta para cada usuário e retorna os tokens ao cenário. |
| Métricas customizadas | `journey_success` é a proporção de jornadas com todos os checks aprovados. `journey_duration` soma a latência das três chamadas, excluindo as pausas. |
| Modelo fechado | O executor `ramping-vus` controla o número de usuários. Cada usuário só inicia outra iteração quando termina a anterior, portanto a vazão varia com a latência e as pausas. |

O enunciado informa o limite de 400 ms sem especificar percentil. O cenário aplica esse valor ao p95 de cada rota, e os resumos também registram p90, p99 e máximo.

## Bônus do laboratório

O piloto identificou duas rotas acima de 400 ms a 80 req/s de carga nominal. A listagem de produtos chegou a **801,4 ms de p95** e a busca a **2.002,1 ms de p95**. Para reproduzir o experimento de cinco segundos, execute os comandos separadamente e reinicie a API entre eles.

```bash
k6 run -e PROFILE=products -e RATE=80 -e SECONDS=5 -e P95_LIMIT=400 --summary-export=results/products-80.json performance/load.js
k6 run -e PROFILE=search -e RATE=80 -e SECONDS=5 -e P95_LIMIT=400 --summary-export=results/search-80.json performance/load.js
```

O k6 gera os resumos e sinaliza a violação do limite com código de saída 99 quando a latência reproduz a degradação. O cenário de bônus usa taxa de chegada para isolar o comportamento de cada rota.

| Perfil | Rota medida | Taxas por segundo |
| --- | --- | --- |
| `products` | GET /products | 10, 45, 80, 120 |
| `search` | GET /search/products | 10, 45, 80, 120 |
| `orders` | GET /orders | 10, 45, 80, 120 |
| `checkout` | POST /orders | 2, 5, 10, 20 jornadas |

O checkout faz três requisições por jornada. A taxa de requisições ao serviço é aproximadamente três vezes a taxa de jornadas. O k6 mede a rota alvo separadamente das chamadas auxiliares.

`BASE_URL` permite alterar o endereço local. `P95_LIMIT` (em ms) e `ERROR_LIMIT` (fração entre 0 e 1) ativam limites opcionais na rota medida. Erros HTTP 503 são contados como falhas na rota alvo e medidos separadamente. Os cenários de descoberta falham se houver iterações descartadas, chamadas faltantes ou respostas inesperadas.

A integração contínua roda o smoke e o cenário fechado com uma instância local da API em cada push ou pull request. Consulte o [plano de testes e relatório](docs/plano-e-relatorio.md) para o método e as evidências.
