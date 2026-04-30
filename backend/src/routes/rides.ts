import { Router, Request, Response } from "express";
import { body, query, param } from "express-validator";
import { validate } from "../middleware/validation";
import { catchAsync } from "../middleware/errorHandler";
import {
  userRateLimit,
  deviceRateLimit,
  requireVerified,
} from "../middleware/auth";
import { dbService } from "../config/database";
import { redisService } from "../config/redis";
import { logger } from "../utils/logger";

const router = Router();

// Validation schemas
const createRideValidation = [
  body("from_location")
    .notEmpty()
    .isLength({ min: 2, max: 100 })
    .withMessage("From location must be 2-100 characters"),
  body("to_location")
    .notEmpty()
    .isLength({ min: 2, max: 100 })
    .withMessage("To location must be 2-100 characters"),
  body("departure_time")
    .isISO8601()
    .withMessage("Invalid departure time format"),
  body("date").isISO8601({ strict: true }).withMessage("Invalid date format"),
  body("available_seats")
    .isInt({ min: 1, max: 8 })
    .withMessage("Available seats must be 1-8"),
  body("total_seats")
    .isInt({ min: 1, max: 8 })
    .withMessage("Total seats must be 1-8"),
  body("price_per_seat")
    .isFloat({ min: 0, max: 10000 })
    .withMessage("Price per seat must be 0-10000"),
  body("vehicle_info.make").notEmpty().withMessage("Vehicle make is required"),
  body("vehicle_info.model")
    .notEmpty()
    .withMessage("Vehicle model is required"),
  body("vehicle_info.color")
    .notEmpty()
    .withMessage("Vehicle color is required"),
  body("vehicle_info.licensePlate")
    .notEmpty()
    .withMessage("License plate is required"),
  body("route")
    .isArray({ min: 2 })
    .withMessage("Route must have at least 2 points"),
  body("instant_booking")
    .isBoolean()
    .withMessage("Instant booking must be boolean"),
];

const searchRidesValidation = [
  query("from").optional().isLength({ min: 1, max: 100 }),
  query("to").optional().isLength({ min: 1, max: 100 }),
  query("date").optional().isISO8601({ strict: true }),
  query("maxPrice").optional().isFloat({ min: 0 }),
  query("minSeats").optional().isInt({ min: 1, max: 8 }),
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 50 }).toInt(),
];

const rideRequestValidation = [
  body("seats_requested")
    .isInt({ min: 1, max: 8 })
    .withMessage("Seats requested must be 1-8"),
  body("message")
    .optional()
    .isLength({ max: 500 })
    .withMessage("Message must be max 500 characters"),
  body("pickup_preference").optional().isLength({ max: 200 }),
  body("dropoff_preference").optional().isLength({ max: 200 }),
];

// CREATE RIDE
router.post(
  "/",
  requireVerified,
  userRateLimit(5, 60), // 5 rides per hour
  validate(createRideValidation),
  catchAsync(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    // Check if user has too many active rides
    const cacheKey = `user_active_rides:${userId}`;
    let activeRides = await redisService.cacheGet<number>(cacheKey);

    if (activeRides === null) {
      // Count from database and cache
      const { data: userRides } = await dbService.searchRides({
        driver_id: userId,
        status: "active",
      });
      const ridesArray = (userRides as any[]) || [];
      activeRides = ridesArray.length || 0;
      await redisService.cacheSet(cacheKey, activeRides, 300); // 5 minutes
    }

    if (activeRides! >= 3) {
      return res.status(400).json({
        error: "Maximum active rides limit reached (3)",
        code: "MAX_ACTIVE_RIDES",
      });
    }

    // Validate departure time is in future
    const departureDateTime = new Date(
      `${req.body.date}T${req.body.departure_time}`
    );
    if (departureDateTime <= new Date()) {
      return res.status(400).json({
        error: "Departure time must be in the future",
        code: "INVALID_DEPARTURE_TIME",
      });
    }

    // Create ride
    const rideData = {
      driver_id: userId,
      from_location: req.body.from_location,
      to_location: req.body.to_location,
      departure_time: req.body.departure_time,
      date: req.body.date,
      available_seats: req.body.available_seats,
      total_seats: req.body.total_seats,
      price_per_seat: req.body.price_per_seat,
      vehicle_info: req.body.vehicle_info,
      route: req.body.route,
      preferences: req.body.preferences || {},
      status: "active" as const,
      instant_booking: req.body.instant_booking || false,
      estimated_duration: req.body.estimated_duration,
    };

    const { data: ride, error } = await dbService.createRide(rideData);

    if (error || !ride) {
      return res.status(500).json({
        error: "Failed to create ride",
        code: "CREATE_RIDE_ERROR",
      });
    }

    // Invalidate relevant caches
    await redisService.cacheDelete(cacheKey);
    await redisService.cacheDelete(`search_rides:*`); // Clear search cache

    logger.info("Ride created", {
      rideId: (ride as any).id,
      userId,
      from: req.body.from_location,
      to: req.body.to_location,
    });

    return res.status(201).json({
      success: true,
      data: ride,
    });
  })
);

// SEARCH RIDES
router.get(
  "/search",
  userRateLimit(60, 15), // 60 searches per 15 minutes
  validate(searchRidesValidation),
  catchAsync(async (req: Request, res: Response) => {
    const {
      from,
      to,
      date,
      maxPrice,
      minSeats,
      page = 1,
      limit = 20,
    } = req.query as any;

    // Create cache key based on search params
    const searchParams = { from, to, date, maxPrice, minSeats, page, limit };
    const cacheKey = `search_rides:${Buffer.from(
      JSON.stringify(searchParams)
    ).toString("base64")}`;

    // Try to get from cache first
    let cachedResults = await redisService.cacheGet(cacheKey);
    if (cachedResults) {
      return res.json({
        success: true,
        data: cachedResults,
        cached: true,
      });
    }

    // Search in database
    const filters = {
      from,
      to,
      date,
      maxPrice: maxPrice ? parseFloat(maxPrice) : undefined,
      minSeats: minSeats ? parseInt(minSeats) : undefined,
    };

    const { data: rides, error } = await dbService.searchRides(filters);

    if (error) {
      return res.status(500).json({
        error: "Failed to search rides",
        code: "SEARCH_ERROR",
      });
    }

    // Apply pagination
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const ridesArray = (rides as any[]) || [];
    const paginatedRides = ridesArray.slice(startIndex, endIndex) || [];

    const result = {
      rides: paginatedRides,
      pagination: {
        page,
        limit,
        total: ridesArray.length || 0,
        totalPages: Math.ceil((ridesArray.length || 0) / limit),
      },
    };

    // Cache results for 5 minutes
    await redisService.cacheSet(cacheKey, result, 300);

    return res.json({
      success: true,
      data: result,
    });
  })
);

// GET RIDE BY ID
router.get(
  "/:rideId",
  param("rideId").isUUID().withMessage("Invalid ride ID"),
  validate([]),
  catchAsync(async (req: Request, res: Response) => {
    const { rideId } = req.params;

    // Try cache first
    const cacheKey = `ride:${rideId}`;
    let ride = await redisService.cacheGet(cacheKey);

    if (!ride) {
      const { data, error } = await dbService.getRideById(rideId);
      if (error || !data) {
        return res.status(404).json({
          error: "Ride not found",
          code: "RIDE_NOT_FOUND",
        });
      }
      ride = data;
      await redisService.cacheSet(cacheKey, ride, 300); // 5 minutes
    }

    return res.json({
      success: true,
      data: ride,
    });
  })
);

// JOIN RIDE REQUEST
router.post(
  "/:rideId/request",
  requireVerified,
  param("rideId").isUUID().withMessage("Invalid ride ID"),
  userRateLimit(20, 60), // 20 requests per hour
  validate([...rideRequestValidation]),
  catchAsync(async (req: Request, res: Response) => {
    const { rideId } = req.params;
    const userId = req.user!.id;

    // Check if ride exists
    const { data: ride, error } = await dbService.getRideById(rideId);
    if (error || !ride) {
      return res.status(404).json({
        error: "Ride not found",
        code: "RIDE_NOT_FOUND",
      });
    }

    // Type assertion for ride object
    const rideData = ride as any;

    // Check if user is driver
    if (rideData.driver_id === userId) {
      return res.status(400).json({
        error: "Cannot request your own ride",
        code: "SELF_REQUEST",
      });
    }

    // Check available seats
    if (rideData.available_seats < req.body.seats_requested) {
      return res.status(400).json({
        error: "Not enough available seats",
        code: "INSUFFICIENT_SEATS",
      });
    }

    // Check if user already has a pending request
    const existingRequests = await dbService.getRideRequests(rideId);
    const requestsArray = (existingRequests.data as any[]) || [];
    if (
      requestsArray.some(
        (r: any) => r.passenger_id === userId && r.status === "pending"
      )
    ) {
      return res.status(400).json({
        error: "You already have a pending request for this ride",
        code: "DUPLICATE_REQUEST",
      });
    }

    // Create ride request
    const requestData = {
      ride_id: rideId,
      passenger_id: userId,
      seats_requested: req.body.seats_requested,
      message: req.body.message,
      pickup_preference: req.body.pickup_preference,
      dropoff_preference: req.body.dropoff_preference,
      status: "pending" as const,
    };

    const { data: request, error: requestError } =
      await dbService.createRideRequest(requestData);

    if (requestError || !request) {
      return res.status(500).json({
        error: "Failed to create ride request",
        code: "CREATE_REQUEST_ERROR",
      });
    }

    // Invalidate ride cache
    await redisService.cacheDelete(`ride:${rideId}`);

    logger.info("Ride request created", {
      requestId: (request as any).id,
      rideId,
      passengerId: userId,
      seatsRequested: req.body.seats_requested,
    });

    return res.status(201).json({
      success: true,
      data: request,
    });
  })
);

// GET MY RIDES (as driver)
router.get(
  "/my/driving",
  userRateLimit(30, 15), // 30 requests per 15 minutes
  catchAsync(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const cacheKey = `user_driving_rides:${userId}`;
    let rides = await redisService.cacheGet(cacheKey);

    if (!rides) {
      const { data, error } = await dbService.searchRides({
        driver_id: userId,
      });
      if (error) {
        return res.status(500).json({
          error: "Failed to fetch rides",
          code: "FETCH_RIDES_ERROR",
        });
      }
      rides = data || [];
      await redisService.cacheSet(cacheKey, rides, 300); // 5 minutes
    }

    return res.json({
      success: true,
      data: rides,
    });
  })
);

// GET MY BOOKINGS (as passenger)
router.get(
  "/my/bookings",
  userRateLimit(30, 15),
  catchAsync(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const cacheKey = `user_bookings:${userId}`;
    let bookings = await redisService.cacheGet(cacheKey);

    if (!bookings) {
      // This would need a custom query to get rides where user is a passenger
      // For now, return empty array - implement based on your database schema
      bookings = [];
      await redisService.cacheSet(cacheKey, bookings, 300);
    }

    return res.json({
      success: true,
      data: bookings,
    });
  })
);

// UPDATE RIDE
router.put(
  "/:rideId",
  requireVerified,
  param("rideId").isUUID().withMessage("Invalid ride ID"),
  userRateLimit(10, 60), // 10 updates per hour
  catchAsync(async (req: Request, res: Response) => {
    const { rideId } = req.params;
    const userId = req.user!.id;

    // Check if user owns the ride
    const { data: ride, error } = await dbService.getRideById(rideId);
    if (error || !ride) {
      return res.status(404).json({
        error: "Ride not found",
        code: "RIDE_NOT_FOUND",
      });
    }

    const rideData = ride as any;
    if (rideData.driver_id !== userId) {
      return res.status(403).json({
        error: "Not authorized to update this ride",
        code: "NOT_AUTHORIZED",
      });
    }

    // Update ride
    const allowedUpdates = [
      "departure_time",
      "available_seats",
      "price_per_seat",
      "preferences",
      "instant_booking",
      "estimated_duration",
    ];

    const updates = Object.keys(req.body)
      .filter((key) => allowedUpdates.includes(key))
      .reduce((obj: any, key) => {
        obj[key] = req.body[key];
        return obj;
      }, {});

    const { data: updatedRide, error: updateError } =
      await dbService.updateRide(rideId, updates);

    if (updateError || !updatedRide) {
      return res.status(500).json({
        error: "Failed to update ride",
        code: "UPDATE_RIDE_ERROR",
      });
    }

    // Invalidate caches
    await redisService.cacheDelete(`ride:${rideId}`);
    await redisService.cacheDelete(`user_driving_rides:${userId}`);

    logger.info("Ride updated", {
      rideId,
      userId,
      updates: Object.keys(updates),
    });

    return res.json({
      success: true,
      data: updatedRide,
    });
  })
);

// CANCEL RIDE
router.post(
  "/:rideId/cancel",
  requireVerified,
  param("rideId").isUUID().withMessage("Invalid ride ID"),
  userRateLimit(5, 60), // 5 cancellations per hour
  catchAsync(async (req: Request, res: Response) => {
    const { rideId } = req.params;
    const userId = req.user!.id;

    // Check if user owns the ride
    const { data: ride, error } = await dbService.getRideById(rideId);
    if (error || !ride) {
      return res.status(404).json({
        error: "Ride not found",
        code: "RIDE_NOT_FOUND",
      });
    }

    const rideData = ride as any;
    if (rideData.driver_id !== userId) {
      return res.status(403).json({
        error: "Not authorized to cancel this ride",
        code: "NOT_AUTHORIZED",
      });
    }

    if (rideData.status !== "active") {
      return res.status(400).json({
        error: "Cannot cancel ride in current status",
        code: "INVALID_STATUS",
      });
    }

    // Cancel ride
    const { data: cancelledRide, error: cancelError } =
      await dbService.updateRide(rideId, {
        status: "cancelled",
      });

    if (cancelError) {
      return res.status(500).json({
        error: "Failed to cancel ride",
        code: "CANCEL_RIDE_ERROR",
      });
    }

    // Invalidate caches
    await redisService.cacheDelete(`ride:${rideId}`);
    await redisService.cacheDelete(`user_driving_rides:${userId}`);

    logger.info("Ride cancelled", { rideId, userId });

    return res.json({
      success: true,
      message: "Ride cancelled successfully",
      data: cancelledRide,
    });
  })
);

export default router;
