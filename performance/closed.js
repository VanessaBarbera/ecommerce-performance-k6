import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import { Rate, Trend } from 'k6/metrics';
import { login, request, requireStatus } from './common.js';

const users = Number(__ENV.VUS || 5);
const thinkTime = Number(__ENV.THINK_TIME || 1);
if (!Number.isSafeInteger(users) || users < 1 || users > 100) {
  throw new Error('VUS deve ser um inteiro entre 1 e 100');
}
if (!Number.isFinite(thinkTime) || thinkTime <= 0) {
  throw new Error('THINK_TIME deve ser um número positivo em segundos');
}

const searchTerms = new SharedArray('termos de busca', () =>
  JSON.parse(open('./data/search-terms.json')));
const journeySuccess = new Rate('journey_success');
const journeyDuration = new Trend('journey_duration', true);

export const options = {
  scenarios: {
    customer_journey: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: users },
        { duration: '20s', target: users },
        { duration: '10s', target: 0 },
      ],
    },
  },
  summaryTrendStats: ['avg', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  thresholds: {
    'http_req_duration{name:products}': ['p(95)<=400'],
    'http_req_duration{name:search}': ['p(95)<=400'],
    'http_req_duration{name:orders}': ['p(95)<=400'],
    'http_req_failed{scenario:customer_journey}': ['rate==0'],
    checks: ['rate==1'],
    journey_success: ['rate==1'],
    iterations: ['count>0'],
  },
};

export function setup() {
  requireStatus(request('GET', '/status', 'status'), 200, 'Status da API');
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const password = 'senha-local-k6';
  const tokens = [];
  for (let index = 0; index < users; index++) {
    const email = `journey-${runId}-${index}@example.test`;
    requireStatus(request('POST', '/auth/register', 'cadastro', null, {
      name: `Cliente de teste ${index + 1}`, email, password,
    }), 201, 'Cadastrar cliente');
    tokens.push(login(email, password));
  }
  sleep(1);
  return { tokens };
}

export default function ({ tokens }) {
  const { idInTest, iterationInScenario } = exec.vu;
  const token = tokens[idInTest - 1];
  const term = searchTerms[(idInTest - 1 + iterationInScenario) % searchTerms.length];

  const products = request('GET', '/products?limit=10', 'products');
  const productsOk = check(products, {
    'listagem retorna produtos': (r) => r.status === 200 && r.json('items')?.length > 0,
  });

  sleep(thinkTime);
  const search = request('GET', `/search/products?q=${encodeURIComponent(term)}&limit=10`, 'search');
  const searchOk = check(search, {
    'busca retorna itens do termo consultado': (r) => {
      if (r.status !== 200) return false;
      const items = r.json('items');
      return Array.isArray(items) && items.length > 0 && items.every((item) =>
        `${item.name} ${item.description}`.toLowerCase().includes(term));
    },
  });

  sleep(thinkTime);
  const orders = request('GET', '/orders', 'orders', token);
  const ordersOk = check(orders, {
    'histórico autenticado retorna uma lista': (r) => r.status === 200 && Array.isArray(r.json('items')),
  });

  journeySuccess.add(productsOk && searchOk && ordersOk);
  journeyDuration.add(products.timings.duration + search.timings.duration + orders.timings.duration);
  sleep(thinkTime);
}
