import express from 'express';
import cors from 'cors';
import { readFile, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BOOKS_PATH = path.join(__dirname, 'data', 'books.json');
const USERS_PATH = path.join(__dirname, 'data', 'users.json');

async function loadJson(filePath) {
  try {
    const raw = await readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

async function saveJson(filePath, data) {
  await writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function normalizeBook(book) {
  return {
    coverUrl: null,
    reviews: [],
    history: [],
    ...book
  };
}

function updateOverdueStatus(book) {
  if (book.status === 'borrowed' && book.dueDate) {
    const today = new Date().toISOString().slice(0, 10);
    if (book.dueDate < today) {
      book.status = 'overdue';
      book.history = book.history || [];
      book.history.push({
        when: new Date().toISOString(),
        action: 'auto-overdue',
        note: 'Статус обновлён автоматически по просрочке'
      });
    }
  }
}

async function loadBooks() {
  const books = (await loadJson(BOOKS_PATH)).map(normalizeBook);
  let changed = false;
  books.forEach((book) => {
    const before = book.status;
    updateOverdueStatus(book);
    if (book.status !== before) changed = true;
  });
  if (changed) {
    await saveBooks(books);
  }
  return books;
}

async function saveBooks(books) {
  return saveJson(BOOKS_PATH, books);
}

async function loadUsers() {
  return await loadJson(USERS_PATH);
}

async function saveUsers(users) {
  return saveJson(USERS_PATH, users);
}

const sessions = new Map();

async function getUserFromSession(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token || !sessions.has(token)) return null;
  return sessions.get(token);
}

function requireAuth(req, res, next) {
  const session = req.sessionUser;
  if (!session) {
    return res.status(401).json({ message: 'Требуется авторизация' });
  }
  next();
}

function requireAdmin(req, res, next) {
  const session = req.sessionUser;
  if (!session) {
    return res.status(401).json({ message: 'Требуется авторизация' });
  }
  if (session.role !== 'admin') {
    return res.status(403).json({ message: 'Нужны права администратора' });
  }
  next();
}

const app = express();
app.use(cors());
app.use(express.json());

app.use(async (req, res, next) => {
  req.sessionUser = await getUserFromSession(req);
  next();
});

app.post('/api/auth/register', async (req, res) => {
  const { alias, password } = req.body;
  if (!alias || !password) {
    return res.status(400).json({ message: 'Нужно имя и пароль' });
  }

  const users = await loadUsers();
  if (users.some((u) => u.alias === alias)) {
    return res.status(400).json({ message: 'Имя уже занято' });
  }

  const nextId = users.reduce((max, u) => Math.max(max, u.id), 0) + 1;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = { id: nextId, alias, passwordHash, role: 'reader' };
  users.push(user);
  await saveUsers(users);

  res.status(201).json({ id: user.id, alias: user.alias, role: user.role });
});

app.post('/api/auth/login', async (req, res) => {
  const { alias, password } = req.body;
  if (!alias || !password) {
    return res.status(400).json({ message: 'Нужно имя и пароль' });
  }

  const users = await loadUsers();
  const user = users.find((u) => u.alias === alias);
  if (!user) {
    return res.status(401).json({ message: 'Неверные данные' });
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    return res.status(401).json({ message: 'Неверные данные' });
  }

  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, { id: user.id, alias: user.alias, role: user.role });

  res.json({ token, alias: user.alias, role: user.role });
});

function paginate(items, page = 1, perPage = 20) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const normalizedPage = Math.min(Math.max(1, page), pages);
  const start = (normalizedPage - 1) * perPage;
  const end = start + perPage;
  return {
    data: items.slice(start, end),
    meta: { total, page: normalizedPage, perPage, pages }
  };
}

function applySort(items, sortBy, order) {
  if (!sortBy) return items;
  const direction = order === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const av = a[sortBy];
    const bv = b[sortBy];
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * direction;
    }
    return String(av).localeCompare(String(bv)) * direction;
  });
}

app.get('/api/books', async (req, res) => {
  const { search, status, sortBy, order, page = 1, perPage = 20 } = req.query;
  let books = await loadBooks();

  if (status) {
    books = books.filter((b) => b.status === status);
  }
  if (search) {
    const q = String(search).trim().toLowerCase();
    books = books.filter(
      (b) =>
        (b.title || '').toLowerCase().includes(q) ||
        (b.author || '').toLowerCase().includes(q) ||
        (b.category || '').toLowerCase().includes(q)
    );
  }

  books = applySort(books, sortBy, order);
  const result = paginate(books, Number(page), Number(perPage));

  res.json(result);
});

app.get('/api/books/:id', async (req, res) => {
  const id = Number(req.params.id);
  const books = await loadBooks();
  const book = books.find((b) => b.id === id);
  if (!book) return res.status(404).json({ message: 'Книга не найдена' });
  res.json(book);
});

function addHistory(book, userAlias, action, note) {
  book.history = book.history || [];
  book.history.unshift({
    when: new Date().toISOString(),
    user: userAlias,
    action,
    note
  });
  if (book.history.length > 50) {
    book.history = book.history.slice(0, 50);
  }
}

app.post('/api/books', requireAuth, async (req, res) => {
  const books = await loadBooks();
  const nextId = books.reduce((max, book) => Math.max(max, book.id), 0) + 1;
  const book = normalizeBook({
    id: nextId,
    title: req.body.title,
    author: req.body.author,
    category: req.body.category,
    year: req.body.year,
    status: 'available',
    reader: null,
    dueDate: null,
    coverUrl: req.body.coverUrl || null,
    reviews: [],
    history: []
  });
  addHistory(book, req.sessionUser.alias, 'create', 'Добавлена книга');
  books.unshift(book);
  await saveBooks(books);
  res.status(201).json(book);
});

app.put('/api/books/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const books = await loadBooks();
  const idx = books.findIndex((b) => b.id === id);
  if (idx === -1) {
    return res.status(404).json({ message: 'Книга не найдена' });
  }

  const book = books[idx];
  const old = { ...book };
  const updates = req.body;
  books[idx] = { ...book, ...updates };
  addHistory(
    books[idx],
    req.sessionUser.alias,
    'update',
    `Изменены поля: ${Object.keys(updates).join(', ')}`
  );
  await saveBooks(books);
  res.json(books[idx]);
});

app.delete('/api/books/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const books = await loadBooks();
  const book = books.find((b) => b.id === id);
  if (!book) {
    return res.status(404).json({ message: 'Книга не найдена' });
  }
  const next = books.filter((b) => b.id !== id);
  await saveBooks(next);
  res.json({ success: true });
});

app.get('/api/books/:id/reviews', async (req, res) => {
  const id = Number(req.params.id);
  const books = await loadBooks();
  const book = books.find((b) => b.id === id);
  if (!book) return res.status(404).json({ message: 'Книга не найдена' });
  res.json(book.reviews || []);
});

app.post('/api/books/:id/reviews', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const { rating, text } = req.body;
  const books = await loadBooks();
  const book = books.find((b) => b.id === id);
  if (!book) return res.status(404).json({ message: 'Книга не найдена' });
  const reviewId = (book.reviews || []).reduce((max, r) => Math.max(max, r.id || 0), 0) + 1;
  const review = {
    id: reviewId,
    userId: req.sessionUser.id,
    userAlias: req.sessionUser.alias,
    rating: Number(rating) || 0,
    text: String(text || '').trim(),
    createdAt: new Date().toISOString()
  };
  book.reviews = book.reviews || [];
  book.reviews.unshift(review);
  addHistory(book, req.sessionUser.alias, 'review', 'Добавлен отзыв');
  await saveBooks(books);
  res.status(201).json(review);
});

app.delete('/api/books/:id/reviews/:reviewId', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const reviewId = Number(req.params.reviewId);
  const books = await loadBooks();
  const book = books.find((b) => b.id === id);
  if (!book) return res.status(404).json({ message: 'Книга не найдена' });
  const review = (book.reviews || []).find((r) => r.id === reviewId);
  if (!review) return res.status(404).json({ message: 'Отзыв не найден' });
  if (req.sessionUser.role !== 'admin' && review.userId !== req.sessionUser.id) {
    return res.status(403).json({ message: 'Недостаточно прав' });
  }
  book.reviews = (book.reviews || []).filter((r) => r.id !== reviewId);
  addHistory(book, req.sessionUser.alias, 'review-delete', 'Удалён отзыв');
  await saveBooks(books);
  res.json({ success: true });
});

app.get('/api/export', requireAdmin, async (req, res) => {
  const { format = 'json' } = req.query;
  const books = await loadBooks();
  if (format === 'csv') {
    const headers = ['id', 'title', 'author', 'category', 'year', 'status', 'reader', 'dueDate'];
    const rows = books.map((b) =>
      headers.map((h) => JSON.stringify(b[h] ?? '')).join(',')
    );
    res.setHeader('Content-Type', 'text/csv');
    res.send([headers.join(','), ...rows].join('\n'));
  } else {
    res.json(books);
  }
});

app.post('/api/import', requireAdmin, async (req, res) => {
  const { books: incoming } = req.body;
  if (!Array.isArray(incoming)) {
    return res.status(400).json({ message: 'Нужен массив книг' });
  }
  const existing = await loadBooks();
  const maxId = existing.reduce((max, b) => Math.max(max, b.id), 0);
  const withIds = incoming.map((b, idx) => ({ ...normalizeBook(b), id: maxId + idx + 1 }));
  const merged = [...withIds, ...existing];
  await saveBooks(merged);
  res.json({ imported: withIds.length });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Bibliotheca server started on http://localhost:${port}`);
});
