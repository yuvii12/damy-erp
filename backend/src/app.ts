import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth";
import masterDataRoutes from "./routes/masterData";
import inventoryRoutes from "./routes/inventory";
import salesRoutes from "./routes/sales";
import purchaseRoutes from "./routes/purchase";
import { accountingRouter, dashboardRouter, systemRouter, usersRouter } from "./routes/misc";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({
    origin: process.env.APP_URL || "http://localhost:3000",
    credentials: true,
  }));
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

  // Global API rate limit as defense-in-depth (per-route stricter limits also applied, e.g. login).
  app.use("/api", rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "healthy", timestamp: new Date().toISOString() });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api", masterDataRoutes);
  app.use("/api/inventory", inventoryRoutes);
  app.use("/api/sales", salesRoutes);
  app.use("/api/purchase", purchaseRoutes);
  app.use("/api/accounting", accountingRouter);
  app.use("/api/dashboard", dashboardRouter);
  app.use("/api", systemRouter);
  app.use("/api", usersRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
