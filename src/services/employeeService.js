const repo = require("../repositories/employeeRepository");
const cache = require("../cache/cacheService");
const AppError = require("../utils/AppError");

// Request coalescing: concurrent misses for the same key share one DB query
const inFlight = new Map(); // key -> { promise, stale }

function loadOnce(key, loadFromDb) {
  const running = inFlight.get(key);
  if (running) return running.promise; // join the read that is already running

  const entry = { stale: false, promise: null };
  entry.promise = (async () => {
    try {
      const value = await loadFromDb();
      // Skip caching if a write happened while this read was in flight
      if (value !== null && !entry.stale) await cache.setJSON(key, value);
      return value;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, entry);
  return entry.promise;
}

function markStale(keyOrPrefix) {
  for (const [key, entry] of inFlight) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      entry.stale = true;
      inFlight.delete(key);
    }
  }
}

async function invalidateEmployee(id) {
  markStale(cache.KEYS.employee(id));
  await cache.del(cache.KEYS.employee(id));
}

async function invalidateLists() {
  markStale("employees:list:");
  await cache.delByPattern(cache.KEYS.listPattern);
}

// Writes go to MySQL first, then the affected cache keys are deleted
async function createEmployee(input) {
  const employee = await repo.create(input);
  await invalidateLists(); // a new employee changes every list page
  return employee;
}

async function getEmployeeById(id) {
  const key = cache.KEYS.employee(id);

  const cached = await cache.getJSON(key);
  if (cached) return { data: cached, source: "cache" }; // Cache HIT

  const employee = await loadOnce(key, () => repo.findById(id)); // Cache MISS
  if (!employee) throw new AppError(`Employee with id ${id} not found`, 404);
  return { data: employee, source: "database" };
}

async function getAllEmployees({ page, limit }) {
  const key = cache.KEYS.list(page, limit);

  const cached = await cache.getJSON(key);
  if (cached) return { data: cached, source: "cache" };

  const result = await loadOnce(key, async () => {
    const { rows, total } = await repo.findPage({ limit, offset: (page - 1) * limit });
    return {
      employees: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  });
  return { data: result, source: "database" };
}

async function updateEmployee(id, input) {
  const employee = await repo.update(id, input);
  if (!employee) throw new AppError(`Employee with id ${id} not found`, 404);
  await invalidateEmployee(id);
  await invalidateLists();
  return employee;
}

async function deleteEmployee(id) {
  const deleted = await repo.remove(id);
  if (!deleted) throw new AppError(`Employee with id ${id} not found`, 404);
  await invalidateEmployee(id);
  await invalidateLists();
}

module.exports = {
  createEmployee,
  getEmployeeById,
  getAllEmployees,
  updateEmployee,
  deleteEmployee,
};
