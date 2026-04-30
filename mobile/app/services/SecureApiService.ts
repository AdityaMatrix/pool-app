import { config, secureLog } from "../config/environment";

interface ApiResponse<T = any> {
  data?: T;
  error?: string;
  success: boolean;
}

class SecureApiService {
  private baseUrl: string;
  private timeout: number;

  constructor() {
    this.baseUrl = config.api.baseUrl;
    this.timeout = config.api.timeout;
  }

  private async makeRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...options.headers,
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      if (config.performance.enableNetworkLogs) {
        secureLog.debug(`API Success: ${endpoint}`, {
          status: response.status,
          endpoint,
        });
      }

      return { success: true, data };
    } catch (error: any) {
      clearTimeout(timeoutId);

      secureLog.error(`API Error: ${endpoint}`, {
        error: error.message,
        endpoint,
      });

      return {
        success: false,
        error: error.message || "Network request failed",
      };
    }
  }

  public async get<T>(
    endpoint: string,
    headers?: Record<string, string>
  ): Promise<ApiResponse<T>> {
    return this.makeRequest<T>(endpoint, {
      method: "GET",
      headers,
    });
  }

  public async post<T>(
    endpoint: string,
    data?: any,
    headers?: Record<string, string>
  ): Promise<ApiResponse<T>> {
    return this.makeRequest<T>(endpoint, {
      method: "POST",
      headers,
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  public async put<T>(
    endpoint: string,
    data?: any,
    headers?: Record<string, string>
  ): Promise<ApiResponse<T>> {
    return this.makeRequest<T>(endpoint, {
      method: "PUT",
      headers,
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  public async delete<T>(
    endpoint: string,
    headers?: Record<string, string>
  ): Promise<ApiResponse<T>> {
    return this.makeRequest<T>(endpoint, {
      method: "DELETE",
      headers,
    });
  }

  // Secure data handling
  public maskSensitiveData(data: any): any {
    if (!config.security.enableSensitiveDataMasking) {
      return data;
    }

    const sensitiveFields = ["password", "token", "secret", "key", "phone"];

    if (typeof data === "object" && data !== null) {
      const masked = { ...data };

      for (const field of sensitiveFields) {
        if (masked[field]) {
          masked[field] = "***MASKED***";
        }
      }

      return masked;
    }

    return data;
  }
}

export const secureApi = new SecureApiService();
export default SecureApiService;
