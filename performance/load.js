import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate } from 'k6/metrics';
import { checkout, login, request, requireStatus } from './common.js';

const profiles = {
  products: { path: '/products?limit=10' },
  search: { path: '/search/products?q=notebook&limit=10' },
  orders: { path: '/orders', authenticated: true },
  checkout: { authenticated: true },
};
const profileName = __ENV.PROFILE || 'products';
const profile = profiles[profileName];
if (!Object.hasOwn(profiles, profileName)) throw new Error('PROFILE inválido');
const isCheckout = profileName === 'checkout';
const rate = Number(__ENV.RATE || (isCheckout ? 2 : 10));
const seconds = Number(__ENV.SECONDS || 30);
if (![rate, seconds].every((value) => Number.isSafeInteger(value) && value > 0)) {
  throw new Error('RATE e SECONDS devem ser inteiros positivos');
}

const vus = Math.ceil(rate * (isCheckout ? 1 : 3)) + 2;
const expectedStatus = isCheckout ? 201 : 200;
const serviceUnavailable = new Rate('target_http_503');
const unexpectedFailure = new Rate('target_unexpected_failure');
const targetRequests = new Counter('target_requests');

export const options = {
  scenarios: {
    experiment: {
      executor: 'constant-arrival-rate', rate, timeUnit: '1s', duration: `${seconds}s`,
      preAllocatedVUs: vus,
    },
  },
  setupTimeout: '5m',
  summaryTrendStats: ['avg', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  thresholds: {
    [`http_req_duration{name:${profileName}}`]: [__ENV.P95_LIMIT ? `p(95)<=${Number(__ENV.P95_LIMIT)}` : 'p(95)>=0'],
    [`http_req_failed{name:${profileName}}`]: [__ENV.ERROR_LIMIT ? `rate<${Number(__ENV.ERROR_LIMIT)}` : 'rate>=0'],
    target_unexpected_failure: ['rate==0'],
    dropped_iterations: ['count==0'],
    target_requests: [`count>=${rate * seconds}`],
  },
};

export function setup() {
  if (!profile.authenticated) return {};
  if (!isCheckout) {
    const token = login();
    sleep(2);
    return { token };
  }

  const admin = login();
  const product = requireStatus(request('POST', '/products', 'preparar estoque', admin, {
    name: 'Produto do experimento', categoryId: 1, price: 10, stock: rate * seconds + 1,
  }), 201, 'Preparar estoque');
  const tokens = [];
  const runId = Date.now();
  const password = 'senha-local-k6';
  for (let index = 0; index < vus; index++) {
    const email = `k6-${runId}-${index}@example.test`;
    requireStatus(request('POST', '/auth/register', 'preparar conta', null, {
      name: 'Usuário k6', email, password,
    }), 201, 'Preparar conta');
    tokens.push(login(email, password));
  }
  sleep(2);
  return { tokens, productId: product.json('id') };
}

export default function (data) {
  const response = isCheckout
    ? checkout(data.tokens[exec.vu.idInTest - 1], data.productId)
    : request('GET', profile.path, profileName, data.token);
  targetRequests.add(1);
  serviceUnavailable.add(response.status === 503);
  unexpectedFailure.add(response.status !== expectedStatus && response.status !== 503);
  check(response, { 'rota alvo retorna sucesso': (result) => result.status === expectedStatus });
}
