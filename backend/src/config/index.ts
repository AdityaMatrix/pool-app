import dotenv from "dotenv";
import path from "path";
import Joi from "joi";

// Load environment variables
dotenv.config({ path: path.join(__dirname, "../../.env") });

// Configuration schema for validation
const configSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid("development", "production", "test")
    .default("development"),
  PORT: Joi.number().port().default(3001),
  HOST: Joi.string().default("0.0.0.0"),

  // CORS
  CORS_ORIGIN: Joi.string().default("http://localhost:8081"),

  // Supabase
  SUPABASE_URL: Joi.string().uri().required(),
  SUPABASE_ANON_KEY: Joi.string().required(),
  SUPABASE_SERVICE_KEY: Joi.string().required(),

  // Redis
  REDIS_URL: Joi.string().default("redis://localhost:6379"),
  REDIS_PASSWORD: Joi.string().allow("").optional(),
  REDIS_DB: Joi.number().default(0),

  // JWT
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default("7d"),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default("30d"),

  // Session
  SESSION_SECRET: Joi.string().min(32).required(),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: Joi.number().default(900000),
  RATE_LIMIT_MAX_REQUESTS: Joi.number().default(100),
  RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS: Joi.boolean().default(true),

  // Email
  EMAIL_HOST: Joi.string().default("smtp.gmail.com"),
  EMAIL_PORT: Joi.number().default(587),
  EMAIL_SECURE: Joi.boolean().default(false),
  EMAIL_USER: Joi.string().email().optional(),
  EMAIL_PASS: Joi.string().optional(),

  // File Upload
  MAX_FILE_SIZE: Joi.number().default(5242880), // 5MB
  UPLOAD_PATH: Joi.string().default("./uploads"),

  // Database
  DB_POOL_MIN: Joi.number().default(2),
  DB_POOL_MAX: Joi.number().default(10),
  DB_POOL_ACQUIRE_TIMEOUT: Joi.number().default(60000),
  DB_POOL_IDLE_TIMEOUT: Joi.number().default(30000),

  // Socket.IO
  SOCKET_CORS_ORIGIN: Joi.string().default("*"),
  SOCKET_PINGINTERVAL: Joi.number().default(25000),
  SOCKET_PINGTIMEOUT: Joi.number().default(20000),

  // Logging
  LOG_LEVEL: Joi.string()
    .valid("error", "warn", "info", "debug")
    .default("info"),
  LOG_FILE: Joi.string().default("logs/app.log"),

  // External Services
  GOOGLE_MAPS_API_KEY: Joi.string().optional(),
  FIREBASE_SERVER_KEY: Joi.string().optional(),

  // Production
  CLUSTER_WORKERS: Joi.alternatives()
    .try(Joi.string().valid("auto"), Joi.number().min(1))
    .default("auto"),
  GRACEFUL_SHUTDOWN_TIMEOUT: Joi.number().default(30000),
}).unknown();

// Validate configuration
const { error, value: envVars } = configSchema.validate(process.env);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

// Export typed configuration
export const config = {
  server: {
    env: envVars.NODE_ENV,
    port: envVars.PORT,
    host: envVars.HOST,
    isDevelopment: envVars.NODE_ENV === "development",
    isProduction: envVars.NODE_ENV === "production",
    isTest: envVars.NODE_ENV === "test",
  },
  cors: {
    origin: envVars.CORS_ORIGIN.split(",").map((origin: string) =>
      origin.trim()
    ),
  },
  database: {
    supabase: {
      url: envVars.SUPABASE_URL,
      anonKey: envVars.SUPABASE_ANON_KEY,
      serviceKey: envVars.SUPABASE_SERVICE_KEY,
    },
    pool: {
      min: envVars.DB_POOL_MIN,
      max: envVars.DB_POOL_MAX,
      acquireTimeoutMillis: envVars.DB_POOL_ACQUIRE_TIMEOUT,
      idleTimeoutMillis: envVars.DB_POOL_IDLE_TIMEOUT,
    },
  },
  redis: {
    url: envVars.REDIS_URL,
    password: envVars.REDIS_PASSWORD || undefined,
    db: envVars.REDIS_DB,
    retryDelayOnFailover: 100,
    enableReadyCheck: false,
    maxRetriesPerRequest: null,
  },
  auth: {
    jwt: {
      secret: envVars.JWT_SECRET,
      expiresIn: envVars.JWT_EXPIRES_IN,
      refreshExpiresIn: envVars.JWT_REFRESH_EXPIRES_IN,
    },
  },
  session: {
    secret: envVars.SESSION_SECRET,
  },
  rateLimit: {
    windowMs: envVars.RATE_LIMIT_WINDOW_MS,
    max: envVars.RATE_LIMIT_MAX_REQUESTS,
    skipSuccessfulRequests: envVars.RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS,
  },
  email: {
    host: envVars.EMAIL_HOST,
    port: envVars.EMAIL_PORT,
    secure: envVars.EMAIL_SECURE,
    auth: envVars.EMAIL_USER
      ? {
          user: envVars.EMAIL_USER,
          pass: envVars.EMAIL_PASS,
        }
      : undefined,
  },
  upload: {
    maxFileSize: envVars.MAX_FILE_SIZE,
    uploadPath: envVars.UPLOAD_PATH,
  },
  socket: {
    corsOrigin: envVars.SOCKET_CORS_ORIGIN,
    pingInterval: envVars.SOCKET_PINGINTERVAL,
    pingTimeout: envVars.SOCKET_PINGTIMEOUT,
  },
  logging: {
    level: envVars.LOG_LEVEL,
    file: envVars.LOG_FILE,
  },
  external: {
    googleMapsApiKey: envVars.GOOGLE_MAPS_API_KEY,
    firebaseServerKey: envVars.FIREBASE_SERVER_KEY,
  },
  cluster: {
    workers: envVars.CLUSTER_WORKERS,
    gracefulShutdownTimeout: envVars.GRACEFUL_SHUTDOWN_TIMEOUT,
  },
};

export default config;
