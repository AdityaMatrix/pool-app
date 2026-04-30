import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config/index";
import { dbService } from "../config/database";
import { redisService } from "../config/redis";
import { logger } from "../utils/logger";

// Extend Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name: string;
        phone: string;
        branch: string;
        year: number;
        rating: number;
        photo_url?: string;
        is_verified: boolean;
      };
      sessionId?: string;
    }
  }
}

interface JWTPayload {
  userId: string;
  email: string;
  sessionId: string;
  iat: number;
  exp: number;
}

export const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        error: "Access denied. No token provided.",
        code: "NO_TOKEN",
      });
      return;
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify JWT token
    let decoded: JWTPayload;
    try {
      decoded = jwt.verify(token, config.auth.jwt.secret) as JWTPayload;
    } catch (jwtError: any) {
      logger.warn("Invalid JWT token attempt", {
        ip: req.ip,
        userAgent: req.get("User-Agent"),
        error: jwtError.message,
      });

      res.status(401).json({
        error: "Invalid token.",
        code: "INVALID_TOKEN",
      });
      return;
    }

    // Check if session exists in Redis
    const sessionUserId = await redisService.getSession(decoded.sessionId);
    if (!sessionUserId || sessionUserId !== decoded.userId) {
      res.status(401).json({
        error: "Session expired or invalid.",
        code: "SESSION_EXPIRED",
      });
      return;
    }

    // Check if user exists and is active
    const { data: user, error } = await dbService.getUserById(decoded.userId);
    if (error || !user) {
      logger.warn("Token with non-existent user", { userId: decoded.userId });
      res.status(401).json({
        error: "User not found.",
        code: "USER_NOT_FOUND",
      });
      return;
    }

    // Type assertion for the user object
    const typedUser = user as {
      id: string;
      email: string;
      name: string;
      phone: string;
      branch: string;
      year: number;
      rating: number;
      photo_url?: string;
      is_verified: boolean;
    };

    // Extend session TTL on successful authentication
    await redisService.expire(`session:${decoded.sessionId}`, 86400); // 24 hours

    // Attach user to request (ensure proper typing)
    req.user = {
      id: typedUser.id,
      email: typedUser.email,
      name: typedUser.name,
      phone: typedUser.phone,
      branch: typedUser.branch,
      year: typedUser.year,
      rating: typedUser.rating,
      photo_url: typedUser.photo_url,
      is_verified: typedUser.is_verified,
    };
    req.sessionId = decoded.sessionId;

    // Log successful authentication (only in debug mode to avoid spam)
    logger.debug("User authenticated", {
      userId: typedUser.id,
      email: typedUser.email,
      sessionId: decoded.sessionId,
    });

    next();
  } catch (error) {
    logger.error("Authentication middleware error:", error);
    res.status(500).json({
      error: "Internal server error during authentication.",
      code: "AUTH_ERROR",
    });
    return;
  }
};

// Optional authentication middleware (doesn't fail if no token)
export const optionalAuthMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      next(); // Continue without authentication
      return;
    }

    // Use the main auth middleware but catch errors
    await authMiddleware(req, res, (error) => {
      if (error) {
        // Log but don't fail the request
        logger.debug("Optional auth failed, continuing without auth", {
          error,
        });
      }
      next();
    });
  } catch (error) {
    logger.debug("Optional auth middleware error, continuing without auth", {
      error,
    });
    next();
  }
};

// Role-based authorization middleware
export const requireRole = (allowedRoles: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({
        error: "Authentication required.",
        code: "AUTH_REQUIRED",
      });
      return;
    }

    // For now, we'll use simple role checks based on user properties
    // In the future, you might want to add a roles table
    const userRole = req.user.is_verified ? "verified_user" : "user";

    if (!allowedRoles.includes(userRole)) {
      logger.warn("Unauthorized access attempt", {
        userId: req.user.id,
        requiredRoles: allowedRoles,
        userRole,
      });

      res.status(403).json({
        error: "Insufficient permissions.",
        code: "INSUFFICIENT_PERMISSIONS",
      });
      return;
    }

    next();
  };
};

// Device-based rate limiting middleware
export const deviceRateLimit = (maxRequests: number, windowMinutes: number) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      next(); // Skip rate limiting for unauthenticated requests
      return;
    }

    const deviceKey = `device_limit:${req.user.id}:${req.ip}`;
    const windowSeconds = windowMinutes * 60;

    try {
      const { allowed, remaining, resetTime } =
        await redisService.checkRateLimit(
          deviceKey,
          maxRequests,
          windowSeconds
        );

      // Add rate limit headers
      res.set({
        "X-RateLimit-Limit": maxRequests.toString(),
        "X-RateLimit-Remaining": remaining.toString(),
        "X-RateLimit-Reset": new Date(resetTime).toISOString(),
      });

      if (!allowed) {
        logger.warn("Device rate limit exceeded", {
          userId: req.user.id,
          ip: req.ip,
          maxRequests,
          windowMinutes,
        });

        res.status(429).json({
          error: "Too many requests from this device.",
          code: "DEVICE_RATE_LIMIT_EXCEEDED",
          retryAfter: Math.ceil((resetTime - Date.now()) / 1000),
        });
        return;
      }

      next();
    } catch (error) {
      logger.error("Device rate limit error:", error);
      next(); // Continue on error to avoid blocking requests
    }
  };
};

// User-specific rate limiting
export const userRateLimit = (maxRequests: number, windowMinutes: number) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      next();
      return;
    }

    const userKey = `user_limit:${req.user.id}`;
    const windowSeconds = windowMinutes * 60;

    try {
      const { allowed, remaining, resetTime } =
        await redisService.checkRateLimit(userKey, maxRequests, windowSeconds);

      res.set({
        "X-RateLimit-User-Limit": maxRequests.toString(),
        "X-RateLimit-User-Remaining": remaining.toString(),
        "X-RateLimit-User-Reset": new Date(resetTime).toISOString(),
      });

      if (!allowed) {
        logger.warn("User rate limit exceeded", {
          userId: req.user.id,
          maxRequests,
          windowMinutes,
        });

        res.status(429).json({
          error: "Too many requests. Please slow down.",
          code: "USER_RATE_LIMIT_EXCEEDED",
          retryAfter: Math.ceil((resetTime - Date.now()) / 1000),
        });
        return;
      }

      next();
    } catch (error) {
      logger.error("User rate limit error:", error);
      next();
    }
  };
};

// Middleware to check if user is verified
export const requireVerified = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    res.status(401).json({
      error: "Authentication required.",
      code: "AUTH_REQUIRED",
    });
    return;
  }

  if (!req.user.is_verified) {
    res.status(403).json({
      error: "Email verification required.",
      code: "EMAIL_VERIFICATION_REQUIRED",
    });
    return;
  }

  next();
};

// Middleware to attach user session info
export const attachSession = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user || !req.sessionId) {
    next();
    return;
  }

  try {
    // Get additional session info from Redis if needed
    const sessionData = await redisService.getJson(
      `session_data:${req.sessionId}`
    );
    if (sessionData) {
      req.user = { ...req.user, ...sessionData };
    }
  } catch (error) {
    logger.error("Session attachment error:", error);
  }

  next();
};

export default authMiddleware;
