const express = require("express");
const controller = require("../controllers/employeeController");
const validate = require("../middleware/validate");
const {
  createEmployeeSchema,
  updateEmployeeSchema,
  idParamSchema,
  listQuerySchema,
} = require("../validators/employeeValidator");

const router = express.Router();

router.post("/", validate(createEmployeeSchema), controller.create);
router.get("/", validate(listQuerySchema, "query"), controller.getAll);
router.get("/:id", validate(idParamSchema, "params"), controller.getById);
router.put(
  "/:id",
  validate(idParamSchema, "params"),
  validate(updateEmployeeSchema),
  controller.update
);
router.delete("/:id", validate(idParamSchema, "params"), controller.remove);

module.exports = router;
