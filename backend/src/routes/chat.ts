import { Router, Request, Response } from "express";
import { param, query } from "express-validator";
import { validate } from "../middleware/validation";
import { catchAsync, AppError } from "../middleware/errorHandler";
import { userRateLimit } from "../middleware/auth";
import { dbService } from "../config/database";
import { redisService } from "../config/redis";

const router = Router();

// GET CHAT MESSAGES
router.get(
  "/:rideId/messages",
  param("rideId").isUUID().withMessage("Invalid ride ID"),
  validate([
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    query("offset").optional().isInt({ min: 0 }).toInt(),
  ]),
  userRateLimit(60, 15), // 60 requests per 15 minutes
  catchAsync(async (req: Request, res: Response) => {
    const { rideId } = req.params;
    const { limit = 50, offset = 0 } = req.query as any;
    const userId = req.user!.id;

    // Check if user has access to this ride chat
    const { data: ride, error } = await dbService.getRideById(rideId);
    if (error || !ride) {
      throw new AppError("Ride not found", 404, "RIDE_NOT_FOUND");
    }

    const isDriver = (ride as any).driver_id === userId;
    const isPassenger = (ride as any).passengers?.some(
      (p: any) => p.passenger_id === userId
    );

    if (!isDriver && !isPassenger) {
      throw new AppError("Access denied to ride chat", 403, "ACCESS_DENIED");
    }

    // Get messages
    const { data: messages, error: messagesError } =
      await dbService.getChatMessages(rideId, limit, offset);
    if (messagesError) {
      throw new AppError(
        "Failed to fetch messages",
        500,
        "FETCH_MESSAGES_ERROR"
      );
    }

    return res.json({
      success: true,
      data: {
        messages: messages || [],
        pagination: {
          limit,
          offset,
          hasMore: ((messages as any[])?.length || 0) === limit,
        },
      },
    });
  })
);

export default router;
