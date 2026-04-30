// Shared types between frontend and backend

export interface User {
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
}

export interface VehicleInfo {
  make: string;
  model: string;
  color: string;
  licensePlate: string;
  year?: number;
  isAC?: boolean;
  capacity?: number;
}

export interface RidePreferences {
  gender?: "male" | "female" | "any";
  smokingAllowed: boolean;
  musicAllowed: boolean;
  petsAllowed: boolean;
  chatRequired?: boolean;
  verificationRequired?: boolean;
}

export interface Ride {
  id: string;
  driver_id: string;
  from_location: string;
  to_location: string;
  departure_time: string;
  date: string;
  available_seats: number;
  total_seats: number;
  price_per_seat: number;
  vehicle_info: VehicleInfo;
  route: string[];
  preferences: RidePreferences;
  status: "active" | "full" | "completed" | "cancelled" | "in_progress";
  instant_booking: boolean;
  estimated_duration?: string;
  created_at: string;
  updated_at: string;
  // Populated fields from joins
  driver?: User;
  passengers?: RidePassenger[];
  requests?: RideRequest[];
}

export interface RideRequest {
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
  // Populated fields
  passenger?: User;
}

export interface RidePassenger {
  id: string;
  ride_id: string;
  passenger_id: string;
  seats_booked: number;
  pickup_point?: string;
  dropoff_point?: string;
  payment_status: "pending" | "paid" | "refunded";
  status: "booked" | "confirmed" | "completed" | "cancelled";
  joined_at: string;
  // Populated fields
  passenger?: User;
}

export interface ChatMessage {
  id: string;
  ride_id: string;
  sender_id: string;
  message: string;
  message_type: "text" | "system" | "location";
  metadata?: any;
  created_at: string;
  // Populated fields
  sender?: Pick<User, "id" | "name" | "photo_url">;
}

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  data?: any;
  read: boolean;
  created_at: string;
}

// API Request/Response types
export interface CreateRideRequest {
  from_location: string;
  to_location: string;
  departure_time: string;
  date: string;
  available_seats: number;
  total_seats: number;
  price_per_seat: number;
  vehicle_info: VehicleInfo;
  route: string[];
  preferences: RidePreferences;
  instant_booking: boolean;
  estimated_duration?: string;
}

export interface SearchRidesRequest {
  from?: string;
  to?: string;
  date?: string;
  maxPrice?: number;
  minSeats?: number;
  page?: number;
  limit?: number;
}

export interface JoinRideRequest {
  seats_requested: number;
  message?: string;
  pickup_preference?: string;
  dropoff_preference?: string;
}

export interface AuthRequest {
  email: string;
  password: string;
}

export interface RegisterRequest extends AuthRequest {
  name: string;
  phone: string;
  branch: string;
  year: number;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  code?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Socket.IO Event types
export interface SocketChatMessage {
  rideId: string;
  senderId: string;
  senderName: string;
  message: string;
  messageType: "text" | "system" | "location";
  metadata?: any;
}

export interface SocketRideRequest {
  rideId: string;
  passengerId: string;
  passengerName: string;
  passengerPhoto?: string;
  seatsRequested: number;
  message?: string;
  pickupPreference?: string;
  dropoffPreference?: string;
}

export interface SocketLocationUpdate {
  userId: string;
  rideId: string;
  latitude: number;
  longitude: number;
  timestamp: number;
}

// Error types
export interface ApiError {
  message: string;
  code?: string;
  statusCode: number;
  fields?: Record<string, string>;
}

export default {
  User,
  Ride,
  RideRequest,
  RidePassenger,
  ChatMessage,
  Notification,
  CreateRideRequest,
  SearchRidesRequest,
  JoinRideRequest,
  AuthRequest,
  RegisterRequest,
  ApiResponse,
  PaginatedResponse,
  SocketChatMessage,
  SocketRideRequest,
  SocketLocationUpdate,
  ApiError,
};
