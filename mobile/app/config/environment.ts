const getEnvironment = () => {
  if (__DEV__) {
    return 'development';
  }
  
  // Check if running in Expo Go vs production build
  if (typeof __EXPO_DEV__ !== 'undefined' && __EXPO_DEV__) {
    return 'staging';
  }
  
  return 'production';
};

const environment = getEnvironment();

export const config = {
  environment,
  isDevelopment: environment === 'development',
  isStaging: environment === 'staging',
  isProduction: environment === 'production',
  
  // API Configuration
  api: {
    baseUrl: __DEV__ 
      ? 'http://localhost:3001' 
      : 'https://your-production-api.railway.app',
    timeout: 10000,
  },
  
  // Logging Configuration
  logging: {
    enableConsole: __DEV__,
    enableCrashReporting: !__DEV__,
    logLevel: __DEV__ ? 'debug' : 'error',
  },
  
  // Security Configuration
  security: {
    enableSensitiveDataMasking: !__DEV__,
    maxRetryAttempts: 3,
    sessionTimeout: 24 * 60 * 60 * 1000, // 24 hours
  },
  
  // Performance Configuration
  performance: {
    enableDebugMetrics: __DEV__,
    enableNetworkLogs: __DEV__,
  },
};

// Secure Logger
export const secureLog = {
  debug: (message: string, data?: any) => {
    if (config.logging.enableConsole && config.logging.logLevel === 'debug') {
      console.log(`[DEBUG] ${message}`, data);
    }
  },
  
  info: (message: string, data?: any) => {
    if (config.logging.enableConsole) {
      console.log(`[INFO] ${message}`, data);
    }
  },
  
  warn: (message: string, data?: any) => {
    if (config.logging.enableConsole) {
      console.warn(`[WARN] ${message}`, data);
    }
  },
  
  error: (message: string, error?: any) => {
    // Always log errors, even in production
    console.error(`[ERROR] ${message}`, error);
    
    // In production, send to crash reporting service
    if (config.logging.enableCrashReporting) {
      // TODO: Integrate with Sentry or similar service
      // Sentry.captureException(error);
    }
  },
};

export default config; 