const fs = require("fs");
const path = require("path");
const request = require("supertest");
const mysql = require("mysql2/promise");

const config = require("../src/config/env");
const app = require("../src/app");
const pool = require("../src/db/mysql");
const { client, connectRedis } = require("../src/cache/redisClient");
const repo = require("../src/repositories/employeeRepository");

const sample = (overrides = {}) => ({
  name: "Test Employee",
  email: `test${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`,
  department: "Engineering",
  designation: "Software Engineer",
  salary: 50000,
  joining_date: "2025-01-15",
  ...overrides,
});

async function createEmployee(overrides) {
  const res = await request(app).post("/employees").send(sample(overrides));
  expect(res.status).toBe(201);
  return res.body.data;
}

beforeAll(async () => {
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    allowPublicKeyRetrieval: config.db.allowPublicKeyRetrieval,
    multipleStatements: true,
  });
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${config.db.database}\``);
  await conn.query(`USE \`${config.db.database}\``);
  const sql = fs.readFileSync(
    path.join(__dirname, "..", "db", "migrations", "001_create_employees.sql"),
    "utf8"
  );
  await conn.query(sql);
  await conn.end();

  await connectRedis();
});

beforeEach(async () => {
  await pool.query("DELETE FROM employees");
  await client.flushDb();
  jest.restoreAllMocks();
});

afterAll(async () => {
  await client.flushDb();
  await client.close();
  await pool.end();
});

describe("GET /employees/:id", () => {
  test("first read is a cache MISS (MySQL), second read is a cache HIT (Redis)", async () => {
    const emp = await createEmployee();

    const first = await request(app).get(`/employees/${emp.id}`);
    expect(first.status).toBe(200);
    expect(first.headers["x-cache"]).toBe("MISS");
    expect(first.body.source).toBe("database");

    const second = await request(app).get(`/employees/${emp.id}`);
    expect(second.headers["x-cache"]).toBe("HIT");
    expect(second.body.source).toBe("cache");
    expect(second.body.data).toEqual(first.body.data);
  });

  test("cache key is employee:<id>, stored as JSON with a 5 minute TTL", async () => {
    const emp = await createEmployee();
    await request(app).get(`/employees/${emp.id}`);

    const raw = await client.get(`employee:${emp.id}`);
    expect(JSON.parse(raw).email).toBe(emp.email);

    const ttl = await client.ttl(`employee:${emp.id}`);
    expect(ttl).toBeGreaterThan(290);
    expect(ttl).toBeLessThanOrEqual(300);
  });

  test("unknown id returns 404 and nothing is cached", async () => {
    const res = await request(app).get("/employees/99999");
    expect(res.status).toBe(404);
    expect(await client.exists("employee:99999")).toBe(0);
  });

  test("invalid id returns 400", async () => {
    const res = await request(app).get("/employees/abc");
    expect(res.status).toBe(400);
  });
});

describe("cache invalidation", () => {
  test("PUT removes the cached employee, so the next GET returns fresh data", async () => {
    const emp = await createEmployee({ salary: 40000 });
    await request(app).get(`/employees/${emp.id}`);

    const { id, created_at, updated_at, ...body } = emp;
    const put = await request(app).put(`/employees/${emp.id}`).send({ ...body, salary: 65000 });
    expect(put.status).toBe(200);
    expect(await client.exists(`employee:${emp.id}`)).toBe(0);

    const after = await request(app).get(`/employees/${emp.id}`);
    expect(after.headers["x-cache"]).toBe("MISS");
    expect(after.body.data.salary).toBe(65000);
  });

  test("DELETE removes the cached employee", async () => {
    const emp = await createEmployee();
    await request(app).get(`/employees/${emp.id}`);

    const del = await request(app).delete(`/employees/${emp.id}`);
    expect(del.status).toBe(200);
    expect(await client.exists(`employee:${emp.id}`)).toBe(0);

    const after = await request(app).get(`/employees/${emp.id}`);
    expect(after.status).toBe(404);
  });

  test("creating an employee clears the cached employee list", async () => {
    await createEmployee();
    const first = await request(app).get("/employees");
    expect(first.body.pagination.total).toBe(1);
    expect((await request(app).get("/employees")).headers["x-cache"]).toBe("HIT");

    await createEmployee();
    const after = await request(app).get("/employees");
    expect(after.headers["x-cache"]).toBe("MISS");
    expect(after.body.pagination.total).toBe(2);
  });

  test("each page of the list is cached under its own key", async () => {
    for (let i = 0; i < 3; i++) await createEmployee();
    await request(app).get("/employees?page=1&limit=2");
    await request(app).get("/employees?page=2&limit=2");

    expect(await client.exists("employees:list:page:1:limit:2")).toBe(1);
    expect(await client.exists("employees:list:page:2:limit:2")).toBe(1);

    await createEmployee();
    expect(await client.exists("employees:list:page:1:limit:2")).toBe(0);
    expect(await client.exists("employees:list:page:2:limit:2")).toBe(0);
  });
});

describe("resilience", () => {
  test("if Redis fails, reads fall back to MySQL", async () => {
    const emp = await createEmployee();
    jest.spyOn(client, "get").mockRejectedValue(new Error("Redis is down"));
    jest.spyOn(client, "set").mockRejectedValue(new Error("Redis is down"));

    const res = await request(app).get(`/employees/${emp.id}`);
    expect(res.status).toBe(200);
    expect(res.body.source).toBe("database");
    expect(res.body.data.id).toBe(emp.id);
  });

  test("10 requests at once for an uncached employee hit MySQL only once", async () => {
    const emp = await createEmployee();
    const spy = jest.spyOn(repo, "findById");

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => request(app).get(`/employees/${emp.id}`))
    );

    responses.forEach((r) => expect(r.status).toBe(200));
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("validation", () => {
  test("POST with missing or wrong fields returns 400 with the list of errors", async () => {
    const res = await request(app).post("/employees").send({ name: "A", salary: -1 });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toEqual(
      expect.arrayContaining(["name", "email", "salary"])
    );
  });

  test("duplicate email returns 409", async () => {
    const emp = await createEmployee();
    const res = await request(app).post("/employees").send(sample({ email: emp.email }));
    expect(res.status).toBe(409);
  });
});
