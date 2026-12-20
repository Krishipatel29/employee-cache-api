const pool = require("../db/mysql");

const COLUMNS =
  "id, name, email, department, designation, salary, joining_date, created_at, updated_at";

// DECIMAL comes back as a string
function toEmployee(row) {
  if (!row) return null;
  return { ...row, salary: Number(row.salary) };
}

async function create({ name, email, department, designation, salary, joining_date }) {
  const [result] = await pool.execute(
    `INSERT INTO employees (name, email, department, designation, salary, joining_date)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [name, email, department, designation, salary, joining_date]
  );
  return findById(result.insertId);
}

async function findById(id) {
  const [rows] = await pool.execute(`SELECT ${COLUMNS} FROM employees WHERE id = ?`, [id]);
  return toEmployee(rows[0]);
}

async function findPage({ limit, offset }) {
  // limit/offset are validated integers
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM employees ORDER BY id ASC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`
  );
  const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM employees");
  return { rows: rows.map(toEmployee), total };
}

async function update(id, { name, email, department, designation, salary, joining_date }) {
  const [result] = await pool.execute(
    `UPDATE employees
     SET name = ?, email = ?, department = ?, designation = ?, salary = ?, joining_date = ?
     WHERE id = ?`,
    [name, email, department, designation, salary, joining_date, id]
  );
  if (result.affectedRows === 0) return null;
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.execute("DELETE FROM employees WHERE id = ?", [id]);
  return result.affectedRows > 0;
}

module.exports = { create, findById, findPage, update, remove };
