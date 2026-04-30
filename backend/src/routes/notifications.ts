import { Router, Request, Response } from "express";
import { param } from "express-validator";
import { validate } from "../middleware/validation";
import { catchAsync, AppError } from "../middleware/errorHandler";
import { userRateLimit } from "../middleware/auth";
import { dbService } from "../config/database";

const router = Router();

// GET USER NOTIFICATIONS
router.get(
  "/",
  userRateLimit(30, 15), // 30 requests per 15 minutes
  catchAsync(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const { data: notifications, error } = await dbService.getUserNotifications(
      userId
    );
    if (error) {
      throw new AppError(
        "Failed to fetch notifications",
        500,
        "FETCH_NOTIFICATIONS_ERROR"
      );
    }

    return res.json({
      success: true,
      data: notifications || [],
    });
  })
);

// MARK NOTIFICATION AS READ
router.put(
  "/:notificationId/read",
  param("notificationId").isUUID().withMessage("Invalid notification ID"),
  validate([]),
  userRateLimit(60, 15), // 60 requests per 15 minutes
  catchAsync(async (req: Request, res: Response) => {
    const { notificationId } = req.params;

    const { error } = await dbService.markNotificationAsRead(notificationId);
    if (error) {
      throw new AppError(
        "Failed to update notification",
        500,
        "UPDATE_NOTIFICATION_ERROR"
      );
    }

    return res.json({
      success: true,
      message: "Notification marked as read",
    });
  })
);

export default router;
