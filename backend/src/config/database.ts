import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { config } from "./index";
import { logger } from "../utils/logger";

// Database types (you can generate these with Supabase CLI)
export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          name: string;
          phone: string;
          branch: string;
          year: number;
          rating: number;
          photo_url?: string;
          is_verified: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<
          Database["public"]["Tables"]["users"]["Row"],
          "id" | "created_at" | "updated_at"
        >;
        Update: Partial<Database["public"]["Tables"]["users"]["Insert"]>;
      };
      rides: {
        Row: {
          id: string;
          driver_id: string;
          from_location: string;
          to_location: string;
          departure_time: string;
          date: string;
          available_seats: number;
          total_seats: number;
          price_per_seat: number;
          vehicle_info: any;
          route: string[];
          preferences: any;
          status: "active" | "full" | "completed" | "cancelled" | "in_progress";
          instant_booking: boolean;
          estimated_duration?: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<
          Database["public"]["Tables"]["rides"]["Row"],
          "id" | "created_at" | "updated_at"
        >;
        Update: Partial<Database["public"]["Tables"]["rides"]["Insert"]>;
      };
      ride_requests: {
        Row: {
          id: string;
          ride_id: string;
          passenger_id: string;
          seats_requested: number;
          message?: string;
          pickup_preference?: string;
          dropoff_preference?: string;
          status: "pending" | "accepted" | "rejected" | "cancelled";
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<
          Database["public"]["Tables"]["ride_requests"]["Row"],
          "id" | "created_at" | "updated_at"
        >;
        Update: Partial<
          Database["public"]["Tables"]["ride_requests"]["Insert"]
        >;
      };
      ride_passengers: {
        Row: {
          id: string;
          ride_id: string;
          passenger_id: string;
          seats_booked: number;
          pickup_point?: string;
          dropoff_point?: string;
          payment_status: "pending" | "paid" | "refunded";
          status: "booked" | "confirmed" | "completed" | "cancelled";
          joined_at: string;
        };
        Insert: Omit<
          Database["public"]["Tables"]["ride_passengers"]["Row"],
          "id" | "joined_at"
        >;
        Update: Partial<
          Database["public"]["Tables"]["ride_passengers"]["Insert"]
        >;
      };
      chat_messages: {
        Row: {
          id: string;
          ride_id: string;
          sender_id: string;
          message: string;
          message_type: "text" | "system" | "location";
          metadata?: any;
          created_at: string;
        };
        Insert: Omit<
          Database["public"]["Tables"]["chat_messages"]["Row"],
          "id" | "created_at"
        >;
        Update: Partial<
          Database["public"]["Tables"]["chat_messages"]["Insert"]
        >;
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: string;
          title: string;
          message: string;
          data?: any;
          read: boolean;
          created_at: string;
        };
        Insert: Omit<
          Database["public"]["Tables"]["notifications"]["Row"],
          "id" | "created_at"
        >;
        Update: Partial<
          Database["public"]["Tables"]["notifications"]["Insert"]
        >;
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
  };
}

// Create Supabase client with service key for server-side operations
export const supabaseAdmin: SupabaseClient<Database> = createClient(
  config.database.supabase.url,
  config.database.supabase.serviceKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    db: {
      schema: "public",
    },
    global: {
      headers: {
        "X-Client-Info": "lnmiit-carpool-backend",
      },
    },
  }
);

// Create Supabase client with anon key for client-side like operations
export const supabase: SupabaseClient<Database> = createClient(
  config.database.supabase.url,
  config.database.supabase.anonKey,
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
    },
    db: {
      schema: "public",
    },
    global: {
      headers: {
        "X-Client-Info": "lnmiit-carpool-backend",
      },
    },
  }
);

// Database utility functions
export class DatabaseService {
  private client: SupabaseClient<Database>;

  constructor(client: SupabaseClient<Database>) {
    this.client = client;
  }

  // Generic query with error handling and logging
  async query<T>(
    operation: () => any,
    operationName: string
  ): Promise<{ data: T | null; error: any }> {
    const startTime = Date.now();

    try {
      const result = await operation();
      const duration = Date.now() - startTime;

      if (result.error) {
        logger.error(`Database error in ${operationName}:`, result.error);
        return { data: null, error: result.error };
      }

      logger.debug(`Database operation ${operationName} completed`, {
        duration: `${duration}ms`,
        rowCount: Array.isArray(result.data) ? result.data.length : 1,
      });

      return { data: result.data, error: null };
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(`Database exception in ${operationName}:`, error);
      return { data: null, error };
    }
  }

  // User operations
  async createUser(userData: Database["public"]["Tables"]["users"]["Insert"]) {
    return this.query(
      () => this.client.from("users").insert(userData).select().single(),
      "createUser"
    );
  }

  async getUserById(userId: string) {
    return this.query(
      () => this.client.from("users").select("*").eq("id", userId).single(),
      "getUserById"
    );
  }

  async getUserByEmail(email: string) {
    return this.query(
      () => this.client.from("users").select("*").eq("email", email).single(),
      "getUserByEmail"
    );
  }

  async updateUser(
    userId: string,
    updates: Database["public"]["Tables"]["users"]["Update"]
  ) {
    return this.query(
      () =>
        this.client
          .from("users")
          .update({ ...updates, updated_at: new Date().toISOString() })
          .eq("id", userId)
          .select()
          .single(),
      "updateUser"
    );
  }

  // Ride operations
  async createRide(rideData: Database["public"]["Tables"]["rides"]["Insert"]) {
    return this.query(
      () => this.client.from("rides").insert(rideData).select().single(),
      "createRide"
    );
  }

  async getRideById(rideId: string) {
    return this.query(
      () =>
        this.client
          .from("rides")
          .select(
            `
          *,
          driver:users!rides_driver_id_fkey(*),
          passengers:ride_passengers(*,passenger:users(*)),
          requests:ride_requests(*,passenger:users(*))
        `
          )
          .eq("id", rideId)
          .single(),
      "getRideById"
    );
  }

  async searchRides(filters: any) {
    let query = this.client
      .from("rides")
      .select(
        `
        *,
        driver:users!rides_driver_id_fkey(id,name,rating,photo_url,branch,year)
      `
      )
      .eq("status", "active")
      .gt("available_seats", 0);

    if (filters.from) {
      query = query.ilike("from_location", `%${filters.from}%`);
    }
    if (filters.to) {
      query = query.ilike("to_location", `%${filters.to}%`);
    }
    if (filters.date) {
      query = query.eq("date", filters.date);
    }
    if (filters.maxPrice) {
      query = query.lte("price_per_seat", filters.maxPrice);
    }
    if (filters.minSeats) {
      query = query.gte("available_seats", filters.minSeats);
    }

    return this.query(
      () => query.order("departure_time", { ascending: true }),
      "searchRides"
    );
  }

  async updateRide(
    rideId: string,
    updates: Database["public"]["Tables"]["rides"]["Update"]
  ) {
    return this.query(
      () =>
        this.client
          .from("rides")
          .update({ ...updates, updated_at: new Date().toISOString() })
          .eq("id", rideId)
          .select()
          .single(),
      "updateRide"
    );
  }

  // Ride request operations
  async createRideRequest(
    requestData: Database["public"]["Tables"]["ride_requests"]["Insert"]
  ) {
    return this.query(
      () =>
        this.client.from("ride_requests").insert(requestData).select().single(),
      "createRideRequest"
    );
  }

  async updateRideRequest(
    requestId: string,
    updates: Database["public"]["Tables"]["ride_requests"]["Update"]
  ) {
    return this.query(
      () =>
        this.client
          .from("ride_requests")
          .update({ ...updates, updated_at: new Date().toISOString() })
          .eq("id", requestId)
          .select()
          .single(),
      "updateRideRequest"
    );
  }

  async getRideRequests(rideId: string) {
    return this.query(
      () =>
        this.client
          .from("ride_requests")
          .select("*, passenger:users(*)")
          .eq("ride_id", rideId)
          .eq("status", "pending")
          .order("created_at", { ascending: true }),
      "getRideRequests"
    );
  }

  // Passenger operations
  async addPassengerToRide(
    passengerData: Database["public"]["Tables"]["ride_passengers"]["Insert"]
  ) {
    return this.query(
      () =>
        this.client
          .from("ride_passengers")
          .insert(passengerData)
          .select()
          .single(),
      "addPassengerToRide"
    );
  }

  async getRidePassengers(rideId: string) {
    return this.query(
      () =>
        this.client
          .from("ride_passengers")
          .select("*, passenger:users(*)")
          .eq("ride_id", rideId)
          .neq("status", "cancelled")
          .order("joined_at", { ascending: true }),
      "getRidePassengers"
    );
  }

  // Chat operations
  async createChatMessage(
    messageData: Database["public"]["Tables"]["chat_messages"]["Insert"]
  ) {
    return this.query(
      () =>
        this.client.from("chat_messages").insert(messageData).select().single(),
      "createChatMessage"
    );
  }

  async getChatMessages(
    rideId: string,
    limit: number = 50,
    offset: number = 0
  ) {
    return this.query(
      () =>
        this.client
          .from("chat_messages")
          .select("*, sender:users(id,name,photo_url)")
          .eq("ride_id", rideId)
          .order("created_at", { ascending: false })
          .range(offset, offset + limit - 1),
      "getChatMessages"
    );
  }

  // Notification operations
  async createNotification(
    notificationData: Database["public"]["Tables"]["notifications"]["Insert"]
  ) {
    return this.query(
      () =>
        this.client
          .from("notifications")
          .insert(notificationData)
          .select()
          .single(),
      "createNotification"
    );
  }

  async getUserNotifications(userId: string, limit: number = 20) {
    return this.query(
      () =>
        this.client
          .from("notifications")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(limit),
      "getUserNotifications"
    );
  }

  async markNotificationAsRead(notificationId: string) {
    return this.query(
      () =>
        this.client
          .from("notifications")
          .update({ read: true })
          .eq("id", notificationId),
      "markNotificationAsRead"
    );
  }

  // Health check
  async healthCheck() {
    return this.query(
      () => this.client.from("users").select("count").limit(1),
      "healthCheck"
    );
  }
}

// Export database service instances
export const dbService = new DatabaseService(supabaseAdmin);
export const dbClient = new DatabaseService(supabase);

// Health check function
export const checkDatabaseHealth = async (): Promise<boolean> => {
  try {
    const { error } = await dbService.healthCheck();
    return !error;
  } catch (error) {
    logger.error("Database health check failed:", error);
    return false;
  }
};

export default supabase;
