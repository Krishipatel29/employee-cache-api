// Isolated test database and Redis DB 1
process.env.NODE_ENV = "test";
process.env.DB_NAME = process.env.TEST_DB_NAME || "employee_db_test";
process.env.REDIS_URL = process.env.TEST_REDIS_URL || "redis://localhost:6379/1";
