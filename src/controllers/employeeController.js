const service = require("../services/employeeService");

async function create(req, res) {
  const employee = await service.createEmployee(req.valid.body);
  res.status(201).json({ success: true, message: "Employee created", data: employee });
}

async function getById(req, res) {
  const { data, source } = await service.getEmployeeById(req.valid.params.id);
  res.set("X-Cache", source === "cache" ? "HIT" : "MISS");
  res.status(200).json({ success: true, source, data });
}

async function getAll(req, res) {
  const { data, source } = await service.getAllEmployees(req.valid.query);
  res.set("X-Cache", source === "cache" ? "HIT" : "MISS");
  res.status(200).json({ success: true, source, ...data });
}

async function update(req, res) {
  const employee = await service.updateEmployee(req.valid.params.id, req.valid.body);
  res.status(200).json({ success: true, message: "Employee updated", data: employee });
}

async function remove(req, res) {
  await service.deleteEmployee(req.valid.params.id);
  res.status(200).json({ success: true, message: "Employee deleted" });
}

module.exports = { create, getById, getAll, update, remove };
