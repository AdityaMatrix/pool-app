import winston from "winston";
import path from "path";
import { config } from "../config/index";

// Custom log format
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    const logObject = {
      timestamp,
      level,
      message,
      ...(stack ? { stack } : {}),
      ...(Object.keys(meta).length > 0 && { meta }),
    };
    return JSON.stringify(logObject);
  })
);

// Development format for better readability
const devFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: "HH:mm:ss" }),
  winston.format.printf(({ timestamp, level, message, stack }) => {
    return `${timestamp} [${level}]: ${message}${stack ? `\n${stack}` : ""}`;
  })
);

// Create transports
const transports: winston.transport[] = [];

// Console transport
transports.push(
  new winston.transports.Console({
    format: config.server.isDevelopment ? devFormat : logFormat,
    level: config.logging.level,
  })
);

// File transport for production
if (config.server.isProduction || config.server.env === "staging") {
  // Ensure logs directory exists
  const logsDir = path.dirname(config.logging.file);

  transports.push(
    new winston.transports.File({
      filename: config.logging.file,
      format: logFormat,
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
      tailable: true,
    }),
    new winston.transports.File({
      filename: config.logging.file.replace(".log", ".error.log"),
      level: "error",
      format: logFormat,
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
      tailable: true,
    })
  );
}

// Create logger
export const logger = winston.createLogger({
  level: config.logging.level,
  format: logFormat,
  transports,
  exitOnError: false,
  handleExceptions: true,
  handleRejections: true,
});

// Stream for Morgan HTTP logging
export const loggerStream = {
  write: (message: string) => {
    logger.info(message.trim());
  },
};

// Helper functions for structured logging
export const logError = (message: string, error?: Error, meta?: any) => {
  logger.error(message, {
    error: error
      ? {
          name: error.name,
          message: error.message,
          stack: error.stack,
        }
      : undefined,
    ...meta,
  });
};

export const logInfo = (message: string, meta?: any) => {
  logger.info(message, meta);
};

export const logWarn = (message: string, meta?: any) => {
  logger.warn(message, meta);
};

export const logDebug = (message: string, meta?: any) => {
  logger.debug(message, meta);
};

// Performance logging
export const logPerformance = (
  operation: string,
  duration: number,
  meta?: any
) => {
  logger.info(`Performance: ${operation}`, {
    duration: `${duration}ms`,
    performance: true,
    ...meta,
  });
};

// Request logging helper
export const logRequest = (req: any, res: any, duration: number) => {
  logger.info("HTTP Request", {
    method: req.method,
    url: req.url,
    statusCode: res.statusCode,
    duration: `${duration}ms`,
    userAgent: req.get("User-Agent"),
    ip: req.ip,
    userId: req.user?.id,
  });
};

// Database operation logging
export const logDatabaseOperation = (
  operation: string,
  table: string,
  duration: number,
  meta?: any
) => {
  logger.debug(`Database: ${operation}`, {
    table,
    duration: `${duration}ms`,
    database: true,
    ...meta,
  });
};

// Socket.IO logging
export const logSocketEvent = (
  event: string,
  socketId: string,
  userId?: string,
  meta?: any
) => {
  logger.debug(`Socket: ${event}`, {
    socketId,
    userId,
    socket: true,
    ...meta,
  });
};

export default logger;
