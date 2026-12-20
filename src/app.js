const express = require("express");
const employeeRoutes = require("./routes/employeeRoutes");
const { notFound, errorHandler } = require("./middleware/errorHandler");
const { isRedisReady } = require("./cache/redisClient");

const app = express();

app.use(express.json({ limit: "100kb" }));

app.get("/health", (req, res) => {
  res.json({ status: "ok", redis: isRedisReady() ? "connected" : "unavailable" });
});

app.use("/employees", employeeRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
