# Auth & Task API

A REST API built with Node.js and Express. Users register and log in with JWT authentication, then manage their own tasks (CRUD, filtering, search and pagination). Data is stored in SQLite.

## Features
- Register / login with bcrypt-hashed passwords and JWT (7-day expiry)
- Protected routes, with each user able to access only their own tasks
- Task CRUD with status, priority and due date
- Filtering (`status`), search (`q`) and pagination (`page`, `limit`)
- Input validation, centralised error handling, Helmet, CORS and rate limiting on auth routes

## Run it
```bash
npm install
cp .env.example .env     # then set JWT_SECRET
npm run dev
```
API runs on http://localhost:4000. Try the calls in `requests.http` (VS Code REST Client extension).

## Endpoints
| Method | Route | Auth | Description |
|---|---|---|---|
| POST | /api/auth/register | no | Create account |
| POST | /api/auth/login | no | Get a token |
| GET | /api/auth/me | yes | Current user |
| GET | /api/tasks | yes | List tasks (`status`, `q`, `page`, `limit`) |
| POST | /api/tasks | yes | Create task |
| GET/PATCH/DELETE | /api/tasks/:id | yes | Read, update, delete one task |

## Stack
Node.js, Express, SQLite (better-sqlite3), JSON Web Tokens, bcryptjs.
