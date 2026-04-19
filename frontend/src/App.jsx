import { useEffect, useMemo, useState } from 'react';
import {
  addBook,
  createReview,
  deleteBook,
  deleteReview,
  fetchBooks,
  login,
  register,
  setAuthToken,
  updateBook
} from './api';

const STATUS_LABEL = {
  available: 'Доступна',
  borrowed: 'Выдана',
  overdue: 'Просрочена'
};

const STORAGE_KEY = 'bibliotheca_user';

export default function App() {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('title');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);
  const [paging, setPaging] = useState({ page: 1, perPage: 20, pages: 1, total: 0 });
  const [modalOpen, setModalOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ alias: '', password: '', password2: '' });
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : null;
  });
  const [form, setForm] = useState({
    title: '',
    author: '',
    category: 'Классика',
    year: '',
    coverUrl: ''
  });
  const [reviewBook, setReviewBook] = useState(null);
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  useEffect(() => {
    loadBooks();
  }, [filter, query, sortBy, sortOrder, page]);

  async function loadBooks() {
    setLoading(true);
    setError('');
    try {
      const { data, meta } = await fetchBooks({
        search: query,
        status: filter === 'all' ? undefined : filter,
        sortBy,
        order: sortOrder,
        page,
        perPage: paging.perPage
      });
      setBooks(data);
      setPaging(meta);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function openModal() {
    if (!user) {
      openAuth('login');
      return;
    }
    setForm({ title: '', author: '', category: 'Классика', year: '', coverUrl: '' });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
  }

  function openAuth(mode = 'login') {
    setAuthMode(mode);
    setAuthForm({ alias: '', password: '', password2: '' });
    setError('');
    setAuthOpen(true);
  }

  function closeAuth() {
    setAuthOpen(false);
  }

  function setUserAndStore(data) {
    setUser(data);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function logout() {
    setUser(null);
    setAuthToken(null);
    localStorage.removeItem(STORAGE_KEY);
  }

  async function handleAdd(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const newBook = {
        title: form.title,
        author: form.author,
        category: form.category,
        year: Number(form.year) || null,
        coverUrl: form.coverUrl || null,
        status: 'available',
        reader: null,
        dueDate: null
      };
      const saved = await addBook(newBook);
      setBooks((prev) => [saved, ...prev]);
      closeModal();
    } catch (err) {
      setError(err.message);
      if (err.message.toLowerCase().includes('авториза')) openAuth('login');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleBorrow(book) {
    const action = book.status === 'available' ? 'выдать' : 'вернуть';
    if (!window.confirm(`Вы уверены, что хотите ${action} книгу "${book.title}"?`)) return;
    try {
      const now = new Date();
      const dueDate = new Date(now);
      dueDate.setDate(dueDate.getDate() + 14);
      const updates =
        book.status === 'available'
          ? { status: 'borrowed', reader: 'Читатель', dueDate: dueDate.toISOString().slice(0, 10) }
          : { status: 'available', reader: null, dueDate: null };
      const updated = await updateBook(book.id, updates);
      setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
    } catch (err) {
      setError(err.message);
      if (err.message.toLowerCase().includes('авториза')) openAuth('login');
    }
  }

  async function handleDelete(book) {
    if (!window.confirm('Удалить книгу?')) return;
    try {
      await deleteBook(book.id);
      setBooks((prev) => prev.filter((b) => b.id !== book.id));
    } catch (err) {
      setError(err.message);
      if (err.message.toLowerCase().includes('авториза')) openAuth('login');
    }
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setError('');
    setAuthSubmitting(true);

    try {
      if (authMode === 'register') {
        if (!authForm.password || authForm.password !== authForm.password2) {
          throw new Error('Пароли не совпадают');
        }
        await register(authForm.alias, authForm.password);
      }

      const result = await login(authForm.alias, authForm.password);
      setAuthToken(result.token);
      setUserAndStore({ alias: result.alias, role: result.role });
      closeAuth();
    } catch (err) {
      setError(err.message);
    } finally {
      setAuthSubmitting(false);
    }
  }

  function openReviewModal(book) {
    if (!user) {
      openAuth('login');
      return;
    }
    setReviewBook(book);
    setReviewText('');
    setReviewRating(5);
  }

  async function submitReview(e) {
    e.preventDefault();
    if (!reviewBook) return;

    try {
      const review = await createReview(reviewBook.id, reviewRating, reviewText);
      setBooks((prev) =>
        prev.map((b) => (b.id === reviewBook.id ? { ...b, reviews: [review, ...(b.reviews || [])] } : b))
      );
      setReviewBook(null);
    } catch (err) {
      setError(err.message);
      if (err.message.toLowerCase().includes('авториза')) openAuth('login');
    }
  }

  async function removeReview(bookId, reviewId) {
    try {
      await deleteReview(bookId, reviewId);
      setBooks((prev) =>
        prev.map((b) =>
          b.id === bookId ? { ...b, reviews: (b.reviews || []).filter((r) => r.id !== reviewId) } : b
        )
      );
    } catch (err) {
      setError(err.message);
    }
  }

  const sortedAndFiltered = useMemo(() => {
    const lower = query.trim().toLowerCase();
    return books
      .filter((book) => {
        if (filter === 'available') return book.status === 'available';
        if (filter === 'borrowed') return book.status === 'borrowed';
        if (filter === 'overdue') return book.status === 'overdue';
        return true;
      })
      .filter((book) => {
        if (!lower) return true;
        return (
          book.title.toLowerCase().includes(lower) ||
          book.author.toLowerCase().includes(lower) ||
          book.category.toLowerCase().includes(lower)
        );
      });
  }, [books, filter, query]);

  const paginationControls = (
    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '1rem' }}>
      <button
        className="btn"
        disabled={paging.page <= 1}
        onClick={() => setPage((p) => Math.max(1, p - 1))}
      >
        ←
      </button>
      <span>
        Страница {paging.page} / {paging.pages}
      </span>
      <button
        className="btn"
        disabled={paging.page >= paging.pages}
        onClick={() => setPage((p) => Math.min(paging.pages, p + 1))}
      >
        →
      </button>
    </div>
  );

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <div className="title">
            ✦ Bibliotheca
            <span>Система управления фондом</span>
          </div>
          <div className="actions">
            {user ? (
              <>
                <span style={{ marginRight: '1rem', fontFamily: 'Courier Prime, monospace' }}>
                  {user.alias}
                </span>
                <button className="btn" onClick={logout}>
                  Выйти
                </button>
              </>
            ) : (
              <button className="btn" onClick={() => openAuth('login')}>
                Вход
              </button>
            )}
            <button className="btn" onClick={openModal}>
              ＋ Добавить книгу
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        <div className="controls">
          <input
            className="search"
            placeholder="Найти по названию, автору или жанру…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="filters">
            {['all', 'available', 'borrowed', 'overdue'].map((key) => (
              <button
                key={key}
                className={filter === key ? 'filter active' : 'filter'}
                onClick={() => setFilter(key)}
              >
                {key === 'all'
                  ? 'Все'
                  : key === 'available'
                  ? 'Доступные'
                  : key === 'borrowed'
                  ? 'Выданные'
                  : 'Просрочено'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="title">Название</option>
              <option value="author">Автор</option>
              <option value="year">Год</option>
            </select>
            <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value)}>
              <option value="asc">↑</option>
              <option value="desc">↓</option>
            </select>
          </div>
        </div>

        {error ? <div className="notice error">{error}</div> : null}
        {loading ? <div className="notice">Загрузка…</div> : null}

        <div className="grid">
          {sortedAndFiltered.length === 0 && !loading ? (
            <div className="empty">По запросу ничего не найдено.</div>
          ) : (
            sortedAndFiltered.map((book) => {
              const averageRating = (book.reviews || []).reduce((sum, r) => sum + (r.rating || 0), 0);
              const avg = book.reviews && book.reviews.length ? averageRating / book.reviews.length : 0;
              return (
                <div key={book.id} className="card">
                  {book.coverUrl ? (
                    <img
                      src={book.coverUrl}
                      alt={book.title}
                      style={{ width: '100%', borderRadius: '8px', marginBottom: '0.7rem' }}
                    />
                  ) : null}
                  <div className="card-header">
                    <div className="card-title">{book.title}</div>
                    <div className="card-meta">
                      {book.author} · {book.category}
                    </div>
                  </div>
                  <div className="card-body">
                    <div className={`badge ${book.status}`}>{STATUS_LABEL[book.status]}</div>
                    {book.reader ? <div className="info">Читатель: {book.reader}</div> : null}
                    {book.dueDate ? <div className="info">До: {book.dueDate}</div> : null}
                    <div className="info" style={{ marginTop: '0.5rem' }}>
                      Рейтинг: {avg.toFixed(1)} ({(book.reviews || []).length})
                    </div>
                  </div>
                  <div className="card-actions">
                    <button className="btn small" onClick={() => handleToggleBorrow(book)}>
                      {book.status === 'available' ? 'Выдать' : 'Вернуть'}
                    </button>
                    <button className="btn small" onClick={() => openReviewModal(book)}>
                      Отзыв
                    </button>
                    <button className="btn small danger" onClick={() => handleDelete(book)}>
                      Удалить
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {paging.pages > 1 && paginationControls}
      </main>

      {modalOpen ? (
        <div className="modal-overlay" onClick={closeModal}>
          <form className="modal" onSubmit={handleAdd} onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">Добавить книгу</div>
            <div className="field">
              <label>Название</label>
              <input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label>Автор</label>
              <input
                value={form.author}
                onChange={(e) => setForm((p) => ({ ...p, author: e.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label>Категория</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              >
                <option>Классика</option>
                <option>Фантастика</option>
                <option>Детектив</option>
                <option>История</option>
                <option>Философия</option>
                <option>Поэзия</option>
                <option>Наука</option>
                <option>Мистика</option>
                <option>Биография</option>
              </select>
            </div>
            <div className="field">
              <label>Год</label>
              <input
                type="number"
                value={form.year}
                onChange={(e) => setForm((p) => ({ ...p, year: e.target.value }))}
              />
            </div>
            <div className="field">
              <label>Ссылка на обложку (URL)</label>
              <input
                value={form.coverUrl}
                onChange={(e) => setForm((p) => ({ ...p, coverUrl: e.target.value }))}
              />
            </div>
            <div className="actions">
              <button type="button" className="btn" onClick={closeModal} disabled={submitting}>
                Отмена
              </button>
              <button type="submit" className="btn primary" disabled={submitting}>
                {submitting ? 'Сохранение…' : 'Сохранить'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {authOpen ? (
        <div className="modal-overlay" onClick={closeAuth}>
          <form className="modal" onSubmit={handleAuthSubmit} onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">{authMode === 'login' ? 'Вход' : 'Регистрация'}</div>
            <div className="field">
              <label>Псевдоним</label>
              <input
                value={authForm.alias}
                onChange={(e) => setAuthForm((p) => ({ ...p, alias: e.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label>Пароль</label>
              <input
                type="password"
                value={authForm.password}
                onChange={(e) => setAuthForm((p) => ({ ...p, password: e.target.value }))}
                required
              />
            </div>
            {authMode === 'register' ? (
              <div className="field">
                <label>Повтор пароля</label>
                <input
                  type="password"
                  value={authForm.password2}
                  onChange={(e) => setAuthForm((p) => ({ ...p, password2: e.target.value }))}
                  required
                />
              </div>
            ) : null}

            {error ? <div className="notice error">{error}</div> : null}

            <div className="actions">
              <button type="button" className="btn" onClick={closeAuth} disabled={authSubmitting}>
                Отмена
              </button>
              <button type="submit" className="btn primary" disabled={authSubmitting}>
                {authSubmitting ? 'Обработка…' : (authMode === 'login' ? 'Войти' : 'Зарегистрироваться')}
              </button>
            </div>

            <div style={{ marginTop: '1rem', textAlign: 'center', color: 'rgba(196,168,130,0.9)' }}>
              {authMode === 'login' ? (
                <span>
                  Нет аккаунта?{' '}
                  <button type="button" className="btn" style={{ padding: '0.3rem 0.5rem' }} onClick={() => setAuthMode('register')}>
                    Зарегистрироваться
                  </button>
                </span>
              ) : (
                <span>
                  Уже есть аккаунт?{' '}
                  <button type="button" className="btn" style={{ padding: '0.3rem 0.5rem' }} onClick={() => setAuthMode('login')}>
                    Войти
                  </button>
                </span>
              )}
            </div>
          </form>
        </div>
      ) : null}

      {reviewBook ? (
        <div className="modal-overlay" onClick={() => setReviewBook(null)}>
          <form className="modal" onSubmit={submitReview} onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">Отзывы — {reviewBook.title}</div>
            <div className="field">
              <label>Оценка</label>
              <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} ★
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Комментарий</label>
              <textarea
                rows={4}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
              />
            </div>
            <div className="actions">
              <button type="button" className="btn" onClick={() => setReviewBook(null)}>
                Отмена
              </button>
              <button type="submit" className="btn primary">
                Отправить
              </button>
            </div>

            <div style={{ marginTop: '1.5rem' }}>
              <div style={{ marginBottom: '0.5rem', fontWeight: 'bold' }}>Существующие отзывы</div>
              {reviewBook.reviews && reviewBook.reviews.length > 0 ? (
                reviewBook.reviews.map((r) => (
                  <div key={r.id} style={{ marginBottom: '0.75rem', borderBottom: '1px solid rgba(196,168,130,0.2)', paddingBottom: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontFamily: 'Courier Prime, monospace', fontSize: '0.85rem' }}>
                        {r.userAlias} • {new Date(r.createdAt).toLocaleDateString()}
                      </div>
                      <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                        <span style={{ fontFamily: 'Courier Prime, monospace', fontSize: '0.85rem' }}>{'★'.repeat(r.rating)}</span>
                        {(user?.role === 'admin' || user?.alias === r.userAlias) && (
                          <button className="btn small danger" type="button" onClick={() => removeReview(reviewBook.id, r.id)}>
                            Удалить
                          </button>
                        )}
                      </div>
                    </div>
                    <div style={{ marginTop: '0.25rem', fontStyle: 'italic', color: 'rgba(245,234,215,0.8)' }}>{r.text}</div>
                  </div>
                ))
              ) : (
                <div style={{ fontStyle: 'italic', color: 'rgba(245,234,215,0.7)' }}>Пока нет отзывов.</div>
              )}
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
