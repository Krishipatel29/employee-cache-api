# Employee Cache API

An Employee Management REST API built with **Node.js, Express, MySQL and Redis**.

MySQL is the source of truth. Redis sits in front of it as a cache, so repeated reads do not hit the database. Every write keeps the two in sync by clearing the affected cache entries.

**Stack:** Node.js · Express 5 · MySQL 8 · Redis 7 · Zod (validation) · Jest + Supertest (tests) · Docker Compose

---

## Table of contents

1. [How the caching works](#how-the-caching-works)
2. [Quick start (Docker Compose)](#quick-start-docker-compose)
3. [Run without Docker for the API](#run-without-docker-for-the-api)
4. [API reference](#api-reference)
5. [Redis design](#redis-design)
6. [Error handling and validation](#error-handling-and-validation)
7. [Running the tests](#running-the-tests)
8. [Project structure](#project-structure)
9. [Design decisions and trade-offs](#design-decisions-and-trade-offs)

---

## How the caching works

The API uses the **Cache-Aside** pattern.

### Read (GET)

```mermaid
flowchart LR
    A[GET /employees/101] --> B{employee:101<br/>in Redis?}
    B -- Yes: cache HIT --> C[Return data from Redis]
    B -- No: cache MISS --> D[Read from MySQL]
    D --> E[Save in Redis<br/>TTL 5 min]
    E --> F[Return data]
```

### Write (POST / PUT / DELETE)

```mermaid
flowchart LR
    A[PUT or DELETE /employees/101] --> B[Write to MySQL]
    B --> C[Delete employee:101]
    C --> D[Delete all employees:list:* keys]
    D --> E[Return response]
```

- The database is always written **first**, then the cache is **deleted** (not updated). The next read loads fresh data from MySQL.
- `POST` only clears the list caches, because a brand-new employee cannot be in the cache yet.

### Seeing it in action

Every read response tells you where the data came from:

- Response header: `X-Cache: HIT` or `X-Cache: MISS`
- Response body: `"source": "cache"` or `"source": "database"`

The server log shows every cache event:

```
[CACHE MISS] employee:1
[CACHE SET] employee:1 (TTL 300s)
[CACHE HIT] employee:1
[CACHE DEL] employee:1
[CACHE DEL] employees:list:* (2 keys)
[WARN] Redis unavailable (ECONNREFUSED). Reads will use MySQL.
```

---

## Quick start (Docker Compose)

**Needs:** Docker Desktop.

```bash
git clone https://github.com/Krishipatel29/employee-cache-api.git
cd employee-cache-api
docker compose up --build
```

This starts three containers:

| Service | Port | Notes |
|---|---|---|
| `api` | 3000 | Starts after MySQL and Redis are healthy |
| `mysql` | 3306 | The `employees` table is created automatically from `db/migrations` |
| `redis` | 6379 | Cache |

Check that it is running:

```bash
curl http://localhost:3000/health
# {"status":"ok","redis":"connected"}
```

Stop everything with `docker compose down` (add `-v` to also delete the MySQL data).

> If ports 3306 or 6379 are already in use on your machine (for example by XAMPP or another MySQL), stop that service first.

---

## Run without Docker for the API

Use this to run the API with `node` while MySQL and Redis run in Docker (or are installed locally).

**Needs:** Node.js 18+.

```bash
# 1. Start only MySQL and Redis
docker compose up -d mysql redis

# 2. Install packages
npm install

# 3. Create your .env file
cp .env.example .env          # Windows: copy .env.example .env

# 4. Create the database table (only needed if MySQL was not started by docker compose)
npm run migrate

# 5. Start the API
npm start                     # or: npm run dev  (restarts on file changes)
```

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | API port |
| `DB_HOST` | `localhost` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_USER` | `root` | MySQL user |
| `DB_PASSWORD` | `root` | MySQL password (local development only) |
| `DB_NAME` | `employee_db` | Database name |
| `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` | `true` | Needed for MySQL 8 logins without TLS (local/Docker). Set to `false` and use TLS in production |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection URL |
| `CACHE_TTL_SECONDS` | `300` | Cache expiry (5 minutes) |

`.env` is listed in `.gitignore`, so real credentials are never committed. Only `.env.example` is in the repository.

---

## API reference

Base URL: `http://localhost:3000`

A ready-made **Postman collection** is in [`postman/Employee-Cache-API.postman_collection.json`](postman/Employee-Cache-API.postman_collection.json). Import it into Postman and run the requests from top to bottom to see MISS, HIT and invalidation step by step.

| Method | Endpoint | Description | Success |
|---|---|---|---|
| POST | `/employees` | Create an employee | `201 Created` |
| GET | `/employees/:id` | Get an employee by ID (cached) | `200 OK` |
| PUT | `/employees/:id` | Update an employee (full replace) | `200 OK` |
| DELETE | `/employees/:id` | Delete an employee | `200 OK` |
| GET | `/employees?page=1&limit=10` | Get all employees, paginated (cached) | `200 OK` |
| GET | `/health` | API and Redis status | `200 OK` |

### Employee fields

| Field | Type | Rules |
|---|---|---|
| `name` | string | required, 2–100 characters |
| `email` | string | required, valid email, unique |
| `department` | string | required, 2–100 characters |
| `designation` | string | required, 2–100 characters |
| `salary` | number | required, greater than 0 |
| `joining_date` | string | required, `YYYY-MM-DD` |

### Create an employee

```http
POST /employees
Content-Type: application/json

{
  "name": "Krishi Patel",
  "email": "krishi.patel@example.com",
  "department": "Engineering",
  "designation": "Software Engineer Intern",
  "salary": 15000,
  "joining_date": "2027-01-05"
}
```

```json
201 Created
{
  "success": true,
  "message": "Employee created",
  "data": {
    "id": 1,
    "name": "Krishi Patel",
    "email": "krishi.patel@example.com",
    "department": "Engineering",
    "designation": "Software Engineer Intern",
    "salary": 15000,
    "joining_date": "2027-01-05",
    "created_at": "2026-12-18 13:11:26",
    "updated_at": "2026-12-18 13:11:26"
  }
}
```

### Get an employee by ID

```http
GET /employees/1
```

```json
200 OK
X-Cache: MISS

{ "success": true, "source": "database", "data": { "id": 1, "name": "Krishi Patel", ... } }
```

Calling it again within 5 minutes returns `X-Cache: HIT` and `"source": "cache"`.

### Update an employee

`PUT` replaces the whole record, so send all fields.

```http
PUT /employees/1
Content-Type: application/json

{ "name": "Krishi Patel", "email": "krishi.patel@example.com", "department": "Engineering",
  "designation": "Software Engineer", "salary": 20000, "joining_date": "2027-01-05" }
```

```json
200 OK
{ "success": true, "message": "Employee updated", "data": { "id": 1, "salary": 20000, ... } }
```

### Delete an employee

```http
DELETE /employees/1
```

```json
200 OK
{ "success": true, "message": "Employee deleted" }
```

### Get all employees

```http
GET /employees?page=1&limit=10
```

```json
200 OK
X-Cache: MISS

{
  "success": true,
  "source": "database",
  "employees": [ { "id": 1, "name": "Krishi Patel", ... } ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

`page` defaults to 1, `limit` defaults to 10 (maximum 100).

---

## Redis design

| Rule from the assignment | How it is done |
|---|---|
| Employee ID in the key | `employee:<id>`, for example `employee:101` |
| List caching | `employees:list:page:<page>:limit:<limit>` (one key per page) |
| TTL of 5 minutes | Every key is saved with `SET key value EX 300` |
| JSON serialization | `JSON.stringify` before saving, `JSON.parse` after reading |
| Cache HIT / MISS | Handled in `src/services/employeeService.js`, logged and returned in `X-Cache` |
| Invalidation on update/delete | `DEL employee:<id>` after the MySQL write |
| List invalidation on create/update/delete | All `employees:list:*` keys are found with `SCAN` and deleted |
| Redis connection failure | Reads fall back to MySQL. The API never crashes because Redis is down |
| DB and cache consistency | Write to MySQL first, then delete the cache entry (see below) |

### When Redis is down

- The Redis client keeps reconnecting in the background (every 0.5–5 seconds).
- `disableOfflineQueue` makes Redis commands fail immediately instead of waiting, so requests do not hang.
- Every cache call in `src/cache/cacheService.js` catches its own errors. A failed read is treated as a MISS, so the data comes from MySQL.
- Writes (POST/PUT/DELETE) still work, because MySQL is the source of truth.
- `GET /health` shows `"redis": "unavailable"`.
- When Redis comes back, caching starts again automatically.

### Concurrent requests for the same uncached employee (bonus)

If many requests ask for the same uncached employee at the same moment, only **one** of them queries MySQL. The others wait for that same result (request coalescing, sometimes called "single-flight"). This protects the database from a burst of identical queries, known as a **cache stampede**.

It is implemented with an in-memory map of running database reads (`inFlight` in `employeeService.js`). If an update or delete happens while such a read is running, that read's result is not written to the cache, so an old value cannot overwrite the fresh state.

---

## Error handling and validation

All errors use the same JSON format:

```json
400 Bad Request
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "email", "message": "email must be a valid email address" },
    { "field": "salary", "message": "salary must be greater than 0" }
  ]
}
```

| Status | When |
|---|---|
| `200 OK` | Successful read, update or delete |
| `201 Created` | Employee created |
| `400 Bad Request` | Invalid body, invalid ID, invalid `page`/`limit`, unknown fields, or broken JSON |
| `404 Not Found` | Employee or route does not exist |
| `409 Conflict` | Email already used by another employee |
| `500 Internal Server Error` | Unexpected error (details are logged, not sent to the client) |

Validation is done with **Zod** in `src/validators/employeeValidator.js` and runs as middleware, so invalid requests never reach the controller or the database. SQL queries use placeholders (`?`), which prevents SQL injection.

---

## Running the tests

The tests are integration tests: they run the real API against real MySQL and Redis.
They use a separate database (`employee_db_test`) and Redis database number `1`, so your normal data is not touched.

```bash
docker compose up -d mysql redis
npm install
cp .env.example .env
npm test
```

What is tested (12 tests):

- First read is a MISS from MySQL, second read is a HIT from Redis
- Key format `employee:<id>`, JSON value and a TTL of 300 seconds
- 404 for an unknown ID (and nothing is cached), 400 for an invalid ID
- `PUT` and `DELETE` remove the cached employee
- Creating an employee clears the cached list
- Each page of the list has its own cache key, and all pages are cleared on a write
- Redis errors fall back to MySQL
- 10 simultaneous requests for an uncached employee query MySQL only once
- Validation errors (400) and duplicate email (409)

---

## Project structure

```
employee-cache-api/
├── src/
│   ├── app.js                     Express app: middleware, routes, error handler
│   ├── server.js                  Starts the server, connects MySQL and Redis, clean shutdown
│   ├── config/env.js              Reads all settings from .env in one place
│   ├── db/mysql.js                MySQL connection pool
│   ├── cache/
│   │   ├── redisClient.js         Redis connection, reconnects, never crashes the app
│   │   └── cacheService.js        get / set / delete with JSON, TTL, logging and fallback
│   ├── repositories/
│   │   └── employeeRepository.js  SQL queries only
│   ├── services/
│   │   └── employeeService.js     Cache-Aside logic, invalidation, request coalescing
│   ├── controllers/
│   │   └── employeeController.js  Reads the request, sends the response and X-Cache header
│   ├── routes/employeeRoutes.js   URL → validation → controller
│   ├── validators/                Zod schemas
│   ├── middleware/                validate, notFound, errorHandler
│   └── utils/                     AppError, logger
├── db/migrations/
│   └── 001_create_employees.sql   Database schema
├── scripts/migrate.js             npm run migrate
├── tests/                         Jest + Supertest integration tests
├── postman/                       Postman collection
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

Each layer has one job: **routes → validation → controller → service (caching) → repository (SQL)**. The repository knows nothing about Redis, and the controller knows nothing about SQL.

---

## Design decisions and trade-offs

- **Delete the cache on write instead of updating it.** Deleting is simpler and safer: if two writes happen close together, updating the cache could leave the older value in Redis. After a delete, the next read always loads the current row from MySQL.
- **Database first, then cache.** If the MySQL write fails, the cache is untouched and still matches the database.
- **Clear all list pages on any write.** One new or changed employee can shift every page, so every `employees:list:*` key is removed. `SCAN` is used instead of `KEYS` because it does not block Redis on large key sets.
- **TTL as a safety net.** Even if a cache delete fails (for example Redis drops at the exact moment of a write), the stale entry expires within 5 minutes.
- **Request coalescing is in-memory.** It works within one API instance. With several instances behind a load balancer, a short Redis lock (`SET key NX PX`) would be the next step.
- **MySQL is required, Redis is optional.** The server refuses to start without MySQL, but starts and serves requests without Redis.
