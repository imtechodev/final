# Bibliotheca — Library Manager

Этот репозиторий содержит два слоя:

- **Frontend**: `frontend/` — React приложение (Vite)
- **Backend**: `backend/` — Node.js + Express API с хранением в `backend/data/books.json`

## Запуск

### 1) Установить зависимости

В двух терминалах выполните:

```bash
cd frontend
npm install
```

```bash
cd backend
npm install
```

### 2) Запустить сервер

```bash
cd backend
npm run dev
```

### 3) Запустить React-приложение

```bash
cd frontend
npm run dev
```

После запуска откройте в браузере `http://localhost:5173`.

## Использование mockapi.io (опционально)

Если хотите работать с удалённым мок-API (например, `https://mockapi.io/projects/...`), создайте проект на mockapi.io и поставьте URL в переменную окружения:

- Создайте файл `frontend/.env` с содержимым:

```env
VITE_API_BASE=https://YOUR-MOCKAPI-URL
```

- Перезапустите `npm run dev`.

Это переключит все запросы на mockapi вместо локального `backend/`.

## API

- `GET /api/books` — список книг
- `POST /api/books` — добавить книгу
- `PUT /api/books/:id` — обновить книгу
- `DELETE /api/books/:id` — удалить книгу

Сервер хранит данные в файле `backend/data/books.json`.
