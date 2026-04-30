import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import { config } from "../config/index";

// Custom error class
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  public code?: string;

  constructor(message: string, statusCode: number, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.code = code;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Validation error class
export class ValidationError extends AppError {
  public fields: Record<string, string>;

  constructor(message: string, fields: Record<string, string> = {}) {
    super(message, 400, "VALIDATION_ERROR");
    this.fields = fields;
  }
}

// Database error class
export class DatabaseError extends AppError {
  constructor(message: string, originalError?: any) {
    super(message, 500, "DATABASE_ERROR");

    // Log original error for debugging
    if (originalError) {
      logger.error("Database error details:", originalError);
    }
  }
}

// Rate limit error class
export class RateLimitError extends AppError {
  public retryAfter: number;

  constructor(message: string, retryAfter: number) {
    super(message, 429, "RATE_LIMIT_EXCEEDED");
    this.retryAfter = retryAfter;
  }
}

// Handle different types of errors
const handleCastErrorDB = (error: any) => {
  const message = `Invalid ${error.path}: ${error.value}`;
  return new ValidationError(message);
};

const handleDuplicateFieldsDB = (error: any) => {
  const value = error.errmsg?.match(/(["'])(\\?.)*?\1/)?.[0];
  const message = `Duplicate field value: ${value}. Please use another value!`;
  return new ValidationError(message);
};

const handleValidationErrorDB = (error: any) => {
  const errors = Object.values(error.errors).map((el: any) => el.message);
  const message = `Invalid input data. ${errors.join(". ")}`;
  const fields = Object.keys(error.errors).reduce((acc: any, key) => {
    acc[key] = error.errors[key].message;
    return acc;
  }, {});
  return new ValidationError(message, fields);
};

const handleJWTError = () =>
  new AppError("Invalid token. Please log in again!", 401, "INVALID_TOKEN");

const handleJWTExpiredError = () =>
  new AppError(
    "Your token has expired! Please log in again.",
    401,
    "TOKEN_EXPIRED"
  );

const sendErrorDev = (err: AppError, req: Request, res: Response) => {
  // Log error details in development
  logger.error("Development Error:", {
    error: err,
    request: {
      method: req.method,
      url: req.originalUrl,
      headers: req.headers,
      body: req.body,
      params: req.params,
      query: req.query,
    },
  });

  res.status(err.statusCode).json({
    status: "error",
    error: err,
    message: err.message,
    stack: err.stack,
    code: err.code,
  });
};

const sendErrorProd = (err: AppError, req: Request, res: Response) => {
  // Log error for monitoring
  logger.error("Production Error:", {
    message: err.message,
    statusCode: err.statusCode,
    code: err.code,
    isOperational: err.isOperational,
    url: req.originalUrl,
    method: req.method,
    userId: (req as any).user?.id,
    ip: req.ip,
    userAgent: req.get("User-Agent"),
  });

  // Operational, trusted error: send message to client
  if (err.isOperational) {
    const errorResponse: any = {
      status: "error",
      message: err.message,
      code: err.code,
    };

    // Add validation fields if it's a validation error
    if (err instanceof ValidationError) {
      errorResponse.fields = err.fields;
    }

    // Add retry information for rate limiting
    if (err instanceof RateLimitError) {
      errorResponse.retryAfter = err.retryAfter;
    }

    res.status(err.statusCode).json(errorResponse);
  } else {
    // Programming or other unknown error: don't leak error details
    logger.error("Non-operational error:", err);

    res.status(500).json({
      status: "error",
      message: "Something went wrong!",
      code: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Global error handling middleware
export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // Set default values
  err.statusCode = err.statusCode || 500;
  err.status = err.status || "error";

  if (config.server.isDevelopment) {
    sendErrorDev(err, req, res);
  } else {
    let error = { ...err };
    error.message = err.message;

    // Handle specific error types
    if (error.name === "CastError") error = handleCastErrorDB(error);
    if (error.code === 11000) error = handleDuplicateFieldsDB(error);
    if (error.name === "ValidationError")
      error = handleValidationErrorDB(error);
    if (error.name === "JsonWebTokenError") error = handleJWTError();
    if (error.name === "TokenExpiredError") error = handleJWTExpiredError();

    // Handle Supabase errors
    if (error.code && error.code.startsWith("PGRST")) {
      error = new DatabaseError("Database operation failed");
    }

    sendErrorProd(error, req, res);
  }
};

// Async error handler wrapper
export const catchAsync = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
};

// 404 handler
export const notFoundHandler = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const err = new AppError(
    `Can't find ${req.originalUrl} on this server!`,
    404,
    "ROUTE_NOT_FOUND"
  );
  next(err);
};

// Unhandled rejection handler
process.on("unhandledRejection", (err: Error) => {
  logger.error("UNHANDLED REJECTION! 💥 Shutting down...", err);
  process.exit(1);
});

// Uncaught exception handler
process.on("uncaughtException", (err: Error) => {
  logger.error("UNCAUGHT EXCEPTION! 💥 Shutting down...", err);
  process.exit(1);
});

// Classes already exported above individually
