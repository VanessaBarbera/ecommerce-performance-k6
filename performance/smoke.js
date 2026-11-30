import { check } from 'k6';
import { checkout, login, request, requireStatus } from './common.js';

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: { checks: ['rate==1'], http_req_failed: ['rate==0'], http_req_duration: ['p(95)<500'] },
};

export default function () {
  const token = login();
  const products = requireStatus(request('GET', '/products?limit=10', 'products'), 200, 'Produtos');
  const search = requireStatus(request('GET', '/search/products?q=notebook', 'search'), 200, 'Busca');
  const productId = products.json('items.0.id');
  const order = requireStatus(checkout(token, productId), 201, 'Criar pedido');
  const orders = requireStatus(request('GET', '/orders', 'orders', token), 200, 'Listar pedidos');
  check(search, { 'busca retorna produtos': (response) => response.json('items').length > 0 });
  check(orders, {
    'pedido criado aparece na listagem': (response) =>
      response.json('items').some((item) => item.id === order.json('id')),
  });
}
