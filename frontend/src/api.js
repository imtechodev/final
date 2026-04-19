const API_BASE = import.meta.env.VITE_API_BASE || '/api';

function getAuthToken() {
  return localStorage.getItem('bibliotheca_token');
}

function getAuthHeaders() {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function checkResponse(res, errorMessage) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || errorMessage);
  }
  return res.json();
}

export async function fetchBooks(options = {}) {
  const params = new URLSearchParams();
  if (options.search) params.set('search', options.search);
  if (options.status) params.set('status', options.status);
  if (options.sortBy) params.set('sortBy', options.sortBy);
  if (options.order) params.set('order', options.order);
  if (options.page) params.set('page', String(options.page));
  if (options.perPage) params.set('perPage', String(options.perPage));

  const url = `${API_BASE}/books${params.toString() ? `?${params.toString()}` : ''}`;
  const res = await fetch(url);
  return checkResponse(res, 'Ошибка при загрузке списка книг');
}

export async function addBook(book) {
  const res = await fetch(`${API_BASE}/books`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(book)
  });
  return checkResponse(res, 'Ошибка при добавлении книги');
}

export async function updateBook(id, updates) {
  const res = await fetch(`${API_BASE}/books/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(updates)
  });
  return checkResponse(res, 'Ошибка при обновлении книги');
}

export async function deleteBook(id) {
  const res = await fetch(`${API_BASE}/books/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  return checkResponse(res, 'Ошибка при удалении книги');
}

export async function login(alias, password) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ alias, password })
  });
  return checkResponse(res, 'Ошибка входа');
}

export async function register(alias, password) {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ alias, password })
  });
  return checkResponse(res, 'Ошибка регистрации');
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem('bibliotheca_token', token);
  } else {
    localStorage.removeItem('bibliotheca_token');
  }
}

export async function createReview(bookId, rating, text) {
  const res = await fetch(`${API_BASE}/books/${bookId}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ rating, text })
  });
  return checkResponse(res, 'Ошибка при добавлении отзыва');
}

export async function deleteReview(bookId, reviewId) {
  const res = await fetch(`${API_BASE}/books/${bookId}/reviews/${reviewId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  return checkResponse(res, 'Ошибка при удалении отзыва');
}
