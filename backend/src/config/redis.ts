import Redis from "ioredis";
import { config } from "./index";
import { logger } from "../utils/logger";

// Redis client configuration
const redisConfig = {
  ...config.redis,
  lazyConnect: true,
  retryDelayOnFailover: 100,
  enableReadyCheck: false,
  maxRetriesPerRequest: null,
  family: 4, // Use IPv4
  keepAlive: 30000,
  reconnectOnError: (err: Error) => {
    const targetError = "READONLY";
    return err.message.includes(targetError);
  },
};

// Create Redis client
export const redisClient = new Redis(redisConfig);

// Redis event handlers
redisClient.on("connect", () => {
  logger.info("Redis client connected");
});

redisClient.on("ready", () => {
  logger.info("Redis client ready");
});

redisClient.on("error", (error) => {
  logger.error("Redis client error:", error);
});

redisClient.on("close", () => {
  logger.warn("Redis client connection closed");
});

redisClient.on("reconnecting", (time: number) => {
  logger.info(`Redis client reconnecting in ${time}ms`);
});

redisClient.on("end", () => {
  logger.warn("Redis client connection ended");
});

// Redis utility functions
export class RedisService {
  private client: Redis;

  constructor(client: Redis) {
    this.client = client;
  }

  // Basic operations
  async set(key: string, value: any, ttl?: number): Promise<"OK"> {
    const serializedValue =
      typeof value === "object" ? JSON.stringify(value) : value;
    if (ttl) {
      return this.client.setex(key, ttl, serializedValue);
    }
    return this.client.set(key, serializedValue);
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async getJson<T>(key: string): Promise<T | null> {
    const value = await this.client.get(key);
    if (!value) return null;
    try {
      return JSON.parse(value);
    } catch (error) {
      logger.error(`Error parsing JSON for key ${key}:`, error);
      return null;
    }
  }

  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  async exists(key: string): Promise<number> {
    return this.client.exists(key);
  }

  async expire(key: string, seconds: number): Promise<number> {
    return this.client.expire(key, seconds);
  }

  async ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }

  // Hash operations
  async hset(key: string, field: string, value: any): Promise<number> {
    const serializedValue =
      typeof value === "object" ? JSON.stringify(value) : value;
    return this.client.hset(key, field, serializedValue);
  }

  async hget(key: string, field: string): Promise<string | null> {
    return this.client.hget(key, field);
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    return this.client.hgetall(key);
  }

  async hdel(key: string, field: string): Promise<number> {
    return this.client.hdel(key, field);
  }

  // List operations
  async lpush(key: string, value: any): Promise<number> {
    const serializedValue =
      typeof value === "object" ? JSON.stringify(value) : value;
    return this.client.lpush(key, serializedValue);
  }

  async rpush(key: string, value: any): Promise<number> {
    const serializedValue =
      typeof value === "object" ? JSON.stringify(value) : value;
    return this.client.rpush(key, serializedValue);
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    return this.client.lrange(key, start, stop);
  }

  async lpop(key: string): Promise<string | null> {
    return this.client.lpop(key);
  }

  async rpop(key: string): Promise<string | null> {
    return this.client.rpop(key);
  }

  // Set operations
  async sadd(key: string, member: any): Promise<number> {
    const serializedMember =
      typeof member === "object" ? JSON.stringify(member) : member;
    return this.client.sadd(key, serializedMember);
  }

  async srem(key: string, member: any): Promise<number> {
    const serializedMember =
      typeof member === "object" ? JSON.stringify(member) : member;
    return this.client.srem(key, serializedMember);
  }

  async smembers(key: string): Promise<string[]> {
    return this.client.smembers(key);
  }

  async sismember(key: string, member: any): Promise<number> {
    const serializedMember =
      typeof member === "object" ? JSON.stringify(member) : member;
    return this.client.sismember(key, serializedMember);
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
    const userKey = `user:${userId}:sessions`;

    await Promise.all([
      this.set(sessionKey, userId, ttl),
      this.sadd(userKey, sessionId),
      this.expire(userKey, ttl),
    ]);
  }

  async getSession(sessionId: string): Promise<string | null> {
    return this.get(`session:${sessionId}`);
  }

  async deleteSession(sessionId: string): Promise<void> {
    const userId = await this.get(`session:${sessionId}`);
    if (userId) {
      await Promise.all([
        this.del(`session:${sessionId}`),
        this.srem(`user:${userId}:sessions`, sessionId),
      ]);
    }
  }

  async deleteAllUserSessions(userId: string): Promise<void> {
    const userSessionsKey = `user:${userId}:sessions`;
    const sessionIds = await this.smembers(userSessionsKey);

    if (sessionIds.length > 0) {
      const sessionKeys = sessionIds.map((id) => `session:${id}`);
      await Promise.all([
        ...sessionKeys.map((key) => this.del(key)),
        this.del(userSessionsKey),
      ]);
    }
  }

  // Socket.IO session management
  async setSocketSession(socketId: string, userId: string): Promise<void> {
    await this.set(`socket:${socketId}`, userId, 3600); // 1 hour TTL
  }

  async getSocketSession(socketId: string): Promise<string | null> {
    return this.get(`socket:${socketId}`);
  }

  async deleteSocketSession(socketId: string): Promise<void> {
    await this.del(`socket:${socketId}`);
  }

  // Rate limiting
  async checkRateLimit(
    key: string,
    limit: number,
    window: number
  ): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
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
  }

  // Health check
  async ping(): Promise<string> {
    return this.client.ping();
  }

  // Get client for advanced operations
  getClient(): Redis {
    return this.client;
  }
}

export const redisService = new RedisService(redisClient);
export default redisService;
