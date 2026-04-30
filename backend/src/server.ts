import cluster from "cluster";
import os from "os";
import express from "express";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { createClient } from "redis";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import compression from "compression";
import rateLimit from "express-rate-limit";
import session from "express-session";
import RedisStore from "connect-redis";
import "express-async-errors";

import { config } from "./config/index";
import { logger } from "./utils/logger";
import { errorHandler } from "./middleware/errorHandler";
import { notFoundHandler } from "./middleware/notFoundHandler";
import { authMiddleware } from "./middleware/auth";
import { validateRequest } from "./middleware/validation";

// Import Routes
import authRoutes from "./routes/auth";
import userRoutes from "./routes/users";
import rideRoutes from "./routes/rides";
import chatRoutes from "./routes/chat";
import notificationRoutes from "./routes/notifications";

// Import Socket Handlers
import { initializeSocketHandlers } from "./socket/index";

// Import Services
import { redisClient } from "./config/redis";
import { supabase } from "./config/database";

const isDevelopment = process.env.NODE_ENV === "development";
const isProduction = process.env.NODE_ENV === "production";

// Clustering for production
if (isProduction && cluster.isPrimary) {
  const numWorkers =
    process.env.CLUSTER_WORKERS === "auto"
      ? os.cpus().length
      : parseInt(process.env.CLUSTER_WORKERS || "2");

  logger.info(`Master ${process.pid} is running`);
  logger.info(`Starting ${numWorkers} workers...`);

  // Fork workers
  for (let i = 0; i < numWorkers; i++) {
    cluster.fork();
  }

  cluster.on("exit", (worker, code, signal) => {
    logger.warn(
      `Worker ${worker.process.pid} died with code ${code} and signal ${signal}`
    );
    logger.info("Starting a new worker...");
    cluster.fork();
  });

  // Graceful shutdown
  process.on("SIGTERM", () => {
    logger.info("SIGTERM received. Shutting down gracefully...");

    for (const id in cluster.workers) {
      cluster.workers[id]?.kill();
    }

    setTimeout(() => {
      logger.error(
        "Could not close connections in time, forcefully shutting down"
      );
      process.exit(1);
    }, parseInt(process.env.GRACEFUL_SHUTDOWN_TIMEOUT || "30000"));
  });
} else {
  // Worker process or development
  startServer();
}

async function startServer() {
  try {
    // Initialize Express app
    const app = express();
    const server = createServer(app);

    // Initialize Redis clients
    await redisClient.connect();
    const pubClient = redisClient.duplicate();
    const subClient = redisClient.duplicate();
    await Promise.all([pubClient.connect(), subClient.connect()]);

    // Initialize Socket.IO with Redis adapter
    const io = new SocketIOServer(server, {
      cors: {
        origin: config.cors.origin,
        methods: ["GET", "POST"],
        credentials: true,
      },
      pingInterval: parseInt(process.env.SOCKET_PINGINTERVAL || "25000"),
      pingTimeout: parseInt(process.env.SOCKET_PINGTIMEOUT || "20000"),
      transports: ["websocket", "polling"],
    });

    // Setup Redis adapter for Socket.IO clustering
    io.adapter(createAdapter(pubClient, subClient));

    // Security Middleware
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "https:"],
          },
        },
        crossOriginEmbedderPolicy: false,
      })
    );

    // CORS Configuration
    app.use(
      cors({
        origin: config.cors.origin,
        credentials: true,
        methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
      })
    );

    // Compression
    app.use(
      compression({
        filter: (req, res) => {
          if (req.headers["x-no-compression"]) {
            return false;
          }
          return compression.filter(req, res);
        },
      })
    );

    // Request parsing
    app.use(express.json({ limit: "10mb" }));
    app.use(express.urlencoded({ extended: true, limit: "10mb" }));

    // Logging
    if (isDevelopment) {
      app.use(morgan("dev"));
    } else {
      app.use(
        morgan("combined", {
          stream: { write: (message) => logger.info(message.trim()) },
        })
      );
    }

    // Session Configuration
    app.use(
      session({
        store: new RedisStore({ client: redisClient }),
        secret: config.session.secret,
        resave: false,
        saveUninitialized: false,
        cookie: {
          secure: isProduction,
          httpOnly: true,
          maxAge: 24 * 60 * 60 * 1000, // 24 hours
        },
      })
    );

    // Rate Limiting
    const limiter = rateLimit({
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000"), // 15 minutes
      max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100"),
      message: {
        error: "Too many requests from this IP, please try again later.",
      },
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => {
        // Skip rate limiting for successful requests if configured
        return (
          process.env.RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS === "true" &&
          req.method === "GET"
        );
      },
    });

    app.use("/api/", limiter);

    // Health Check
    app.get("/health", (req, res) => {
      res.status(200).json({
        status: "OK",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV,
        version: process.env.npm_package_version || "1.0.0",
        worker: cluster.worker?.id || "single",
      });
    });

    // API Routes
    app.use("/api/auth", authRoutes);
    app.use("/api/users", authMiddleware, userRoutes);
    app.use("/api/rides", authMiddleware, rideRoutes);
    app.use("/api/chat", authMiddleware, chatRoutes);
    app.use("/api/notifications", authMiddleware, notificationRoutes);

    // Socket.IO initialization
    initializeSocketHandlers(io);

    // Error Handling Middleware
    app.use(notFoundHandler);
    app.use(errorHandler);

    // Start server
    const PORT = config.server.port;
    const HOST = config.server.host;

    server.listen(PORT, HOST, () => {
      const workerId = cluster.worker?.id
        ? `Worker ${cluster.worker.id}`
        : "Single process";
      logger.info(`🚀 ${workerId} server running on ${HOST}:${PORT}`);
      logger.info(`📊 Environment: ${process.env.NODE_ENV}`);
      logger.info(`🔄 Redis connected: ${redisClient.status}`);
      logger.info(`💾 Database: Supabase connected`);
    });

    // Graceful shutdown for worker processes
    process.on("SIGTERM", gracefulShutdown);
    process.on("SIGINT", gracefulShutdown);

    async function gracefulShutdown(signal: string) {
      logger.info(`${signal} received. Shutting down gracefully...`);

      server.close(async () => {
        logger.info("HTTP server closed");

        try {
          await Promise.all([
            redisClient.quit(),
            pubClient.quit(),
            subClient.quit(),
          ]);
          logger.info("Redis connections closed");
        } catch (error) {
          logger.error("Error closing Redis connections:", error);
        }

        process.exit(0);
      });

      // Force shutdown after timeout
      setTimeout(() => {
        logger.error(
          "Could not close connections in time, forcefully shutting down"
        );
        process.exit(1);
      }, parseInt(process.env.GRACEFUL_SHUTDOWN_TIMEOUT || "30000"));
    }
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}
 