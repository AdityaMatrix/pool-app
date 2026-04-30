import { Redis } from "@upstash/redis";
import { config } from "./index";
import { logger } from "../utils/logger";

// For Vercel deployment, use Upstash REST API
const isServerless =
  process.env.VERCEL || process.env.NODE_ENV === "production";

// Create Redis client
export const redisClient = isServerless
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : require("./redis").redisClient; // Use existing ioredis for local development

// Redis utility functions (compatible with both ioredis and Upstash)
export class RedisService {
  private client: any;

  constructor(client: any) {
    this.client = client;
  }

  // Basic operations
  async set(key: string, value: any, ttl?: number): Promise<"OK" | null> {
    try {
      const serializedValue =
        typeof value === "object" ? JSON.stringify(value) : value;
      if (ttl) {
        return await this.client.setex(key, ttl, serializedValue);
      }
      return await this.client.set(key, serializedValue);
    } catch (error) {
      logger.error(`Redis SET error for key ${key}:`, error);
      return null;
    }
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      logger.error(`Redis GET error for key ${key}:`, error);
      return null;
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    try {
      const value = await this.client.get(key);
      if (!value) return null;
      return JSON.parse(value);
    } catch (error) {
      logger.error(`Error parsing JSON for key ${key}:`, error);
      return null;
    }
  }

  async del(key: string): Promise<number> {
    try {
      return (await this.client.del(key)) || 0;
    } catch (error) {
      logger.error(`Redis DEL error for key ${key}:`, error);
      return 0;
    }
  }

  async exists(key: string): Promise<number> {
    try {
      return (await this.client.exists(key)) || 0;
    } catch (error) {
      logger.error(`Redis EXISTS error for key ${key}:`, error);
      return 0;
    }
  }

  async expire(key: string, seconds: number): Promise<number> {
    try {
      return (await this.client.expire(key, seconds)) || 0;
    } catch (error) {
      logger.error(`Redis EXPIRE error for key ${key}:`, error);
      return 0;
    }
  }

  async ttl(key: string): Promise<number> {
    try {
      return (await this.client.ttl(key)) || -1;
    } catch (error) {
      logger.error(`Redis TTL error for key ${key}:`, error);
      return -1;
    }
  }

  // Hash operations
  async hset(key: string, field: string, value: any): Promise<number> {
    try {
      const serializedValue =
        typeof value === "object" ? JSON.stringify(value) : value;
      return (await this.client.hset(key, field, serializedValue)) || 0;
    } catch (error) {
      logger.error(`Redis HSET error for key ${key}:`, error);
      return 0;
    }
  }

  async hget(key: string, field: string): Promise<string | null> {
    try {
      return await this.client.hget(key, field);
    } catch (error) {
      logger.error(`Redis HGET error for key ${key}:`, error);
      return null;
    }
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    try {
      return (await this.client.hgetall(key)) || {};
    } catch (error) {
      logger.error(`Redis HGETALL error for key ${key}:`, error);
      return {};
    }
  }

  async hdel(key: string, field: string): Promise<number> {
    try {
      return (await this.client.hdel(key, field)) || 0;
    } catch (error) {
      logger.error(`Redis HDEL error for key ${key}:`, error);
      return 0;
    }
  }

  // Cache patterns
  async cacheSet<T>(key: string, data: T, ttl: number = 3600): Promise<void> {
    await this.set(key, data, ttl);
  }

  async cacheGet<T>(key: string): Promise<T | null> {
    return this.getJson<T>(key);
  }

  async cacheDelete(key: string): Promise<void> {
    await this.del(key);
  }

  // Session management
  async setSession(
    sessionId: string,
    userId: string,
    ttl: number = 86400
  ): Promise<void> {
    const sessionKey = `session:${sessionId}`;
    await this.set(sessionKey, userId, ttl);
  }

  async getSession(sessionId: string): Promise<string | null> {
    return this.get(`session:${sessionId}`);
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.del(`session:${sessionId}`);
  }

  // Rate limiting (simplified for serverless)
  async checkRateLimit(
    key: string,
    limit: number,
    window: number
  ): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
    try {
      const current = await this.client.incr(key);
      if (current === 1) {
        await this.client.expire(key, window);
      }

      const ttl = await this.client.ttl(key);
      const resetTime = Date.now() + ttl * 1000;

      return {
        allowed: current <= limit,
        remaining: Math.max(0, limit - current),
        resetTime,
      };
    } catch (error) {
      logger.error(`Rate limit error for key ${key}:`, error);
      return {
        allowed: true,
        remaining: limit,
        resetTime: Date.now() + window * 1000,
      };
    }
  }

  async ping(): Promise<string> {
    try {
      return (await this.client.ping()) || "PONG";
    } catch (error) {
      logger.error("Redis PING error:", error);
      return "ERROR";
    }
  }

  getClient(): any {
    return this.client;
  }
}

// Create service instance
export const redisService = new RedisService(redisClient);

export default redisService;
