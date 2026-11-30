# Análise de desempenho de uma API REST de e-commerce com Grafana k6

Trabalho de conclusão de curso com quatro experimentos na [API didática do professor](https://github.com/tiagotaq/ecommerce_performance_lab_api). O objetivo é medir a partir de qual carga a latência sobe e quando a API passa a retornar falhas.

## Execução local

Requisitos: Git, Node.js 22 ou superior, npm e Grafana k6 1.5.0. Na raiz deste projeto, prepare a API na mesma revisão usada na integração contínua.

```bash
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git lab-api
git -C lab-api checkout 2aa7a155eaf4d2de665940fcfa5a9d8cfc5e3119
npm --prefix lab-api ci
npm --prefix lab-api start
```

Em outro terminal, rode o smoke com um usuário virtual e uma iteração. O roteiro autentica, lista e busca produtos, cria um pedido e verifica se ele aparece na listagem.

```bash
k6 run performance/smoke.js
```

Reinicie a API antes de cada rodada de carga. Este exemplo executa 45 requisições de listagem por segundo durante 30 segundos.

```bash
k6 run -e PROFILE=products -e RATE=45 -e SECONDS=30 --summary-export=results/products-45.json performance/load.js
```

| Perfil | Rota medida | Taxas por segundo |
| --- | --- | --- |
| `products` | GET /products | 10, 45, 80, 120 |
| `search` | GET /search/products | 10, 45, 80, 120 |
| `orders` | GET /orders | 10, 45, 80, 120 |
| `checkout` | POST /orders | 2, 5, 10, 20 jornadas |

O checkout faz três requisições por jornada. A taxa de requisições ao serviço é aproximadamente três vezes a taxa de jornadas. O k6 mede a rota alvo separadamente das chamadas auxiliares.

`BASE_URL` permite alterar o endereço local. `P95_LIMIT` (em ms) e `ERROR_LIMIT` (fração entre 0 e 1) ativam limites opcionais na rota medida. Erros HTTP 503 são contados como falhas na rota alvo e medidos separadamente. Os cenários de descoberta falham se houver iterações descartadas, chamadas faltantes ou respostas inesperadas.

A integração contínua roda o smoke com uma instância local da API em cada push ou pull request. Consulte o [plano de testes e relatório](docs/plano-e-relatorio.md) para o método e as evidências.
