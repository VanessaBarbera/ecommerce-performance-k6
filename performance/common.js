import http from 'k6/http';
import { fail } from 'k6';

const base = __ENV.BASE_URL || 'http://127.0.0.1:3000';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
  throw new Error('Use a API do laboratório em localhost ou 127.0.0.1.');
}

export function request(method, path, name, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return http.request(method, base + path, body ? JSON.stringify(body) : null, {
    headers, tags: { name }, timeout: '10s',
  });
}

export function requireStatus(response, status, step) {
  if (response.status !== status) fail(`${step}: HTTP ${response.status}, esperado ${status}`);
  return response;
}

export function login(email = 'admin@ecommerce.local', password = '123456') {
  const response = request('POST', '/auth/login', 'login', null, { email, password });
  const token = requireStatus(response, 200, 'Login').json('token');
  if (!token) fail('Login sem token');
  return token;
}

export function checkout(token, productId) {
  const cleared = request('DELETE', '/cart', 'limpar carrinho', token);
  requireStatus(cleared, 204, 'Limpar carrinho');
  const item = request('POST', '/cart/items', 'adicionar item', token, { productId, quantity: 1 });
  requireStatus(item, 201, 'Adicionar item');
  return request('POST', '/orders', 'checkout', token);
}
