const { z } = require("zod");

const employeeBody = z.object({
  name: z.string({ error: "name is required" }).trim().min(2, "name must be at least 2 characters").max(100),
  email: z.string({ error: "email is required" }).trim().toLowerCase().email("email must be a valid email address").max(150),
  department: z.string({ error: "department is required" }).trim().min(2, "department must be at least 2 characters").max(100),
  designation: z.string({ error: "designation is required" }).trim().min(2, "designation must be at least 2 characters").max(100),
  salary: z.number({ error: "salary must be a number" }).positive("salary must be greater than 0").max(99999999),
  joining_date: z.iso.date({ error: "joining_date must be a date like 2025-01-15" }),
});

const createEmployeeSchema = employeeBody.strict();
const updateEmployeeSchema = employeeBody.strict();

const idParamSchema = z.object({
  id: z.coerce
    .number({ error: "id must be a positive whole number" })
    .int("id must be a positive whole number")
    .positive("id must be a positive whole number"),
});

const listQuerySchema = z.object({
  page: z.coerce.number({ error: "page must be a number" }).int().min(1, "page must be 1 or more").default(1),
  limit: z.coerce.number({ error: "limit must be a number" }).int().min(1).max(100, "limit can be at most 100").default(10),
});

module.exports = { createEmployeeSchema, updateEmployeeSchema, idParamSchema, listQuerySchema };
