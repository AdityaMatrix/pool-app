import { Router, Request, Response } from "express";
import { param, body } from "express-validator";
import { validate } from "../middleware/validation";
import { catchAsync, AppError } from "../middleware/errorHandler";
import { userRateLimit } from "../middleware/auth";
import { dbService } from "../config/database";
import { redisService } from "../config/redis";
import { logger } from "../utils/logger";

const router = Router();

// UPDATE PROFILE
router.put(
  "/profile",
  userRateLimit(10, 60), // 10 updates per hour
  validate([
    body("name").optional().isLength({ min: 2, max: 50 }),
    body("phone").optional().isMobilePhone("any"),
    body("branch").optional().isLength({ min: 2, max: 50 }),
    body("year").optional().isInt({ min: 1, max: 5 }),
  ]),
  catchAsync(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const allowedUpdates = ["name", "phone", "branch", "year"];

    const updates = Object.keys(req.body)
      .filter((key) => allowedUpdates.includes(key))
      .reduce((obj: any, key) => {
        obj[key] = req.body[key];
        return obj;
      }, {});

    if (Object.keys(updates).length === 0) {
      throw new AppError("No valid fields to update", 400, "NO_UPDATES");
    }

    const { data: updatedUser, error } = await dbService.updateUser(
      userId,
      updates
    );
    if (error || !updatedUser) {
      throw new AppError("Failed to update profile", 500, "UPDATE_ERROR");
    }

    logger.info("User profile updated", {
      userId,
      updates: Object.keys(updates),
    });

    return res.json({
      success: true,
      message: "Profile updated successfully",
      data: updatedUser,
    });
  })
);

// GET USER BY ID
router.get(
  "/:userId",
  param("userId").isUUID().withMessage("Invalid user ID"),
  validate([]),
  catchAsync(async (req: Request, res: Response) => {
    const { userId } = req.params;

    // Try cache first
    const cacheKey = `user_profile:${userId}`;
    let user = await redisService.cacheGet(cacheKey);

    if (!user) {
      const { data, error } = await dbService.getUserById(userId);
      if (error || !data) {
        throw new AppError("User not found", 404, "USER_NOT_FOUND");
      }

      // Remove sensitive information for public view
      const { ...publicUser } = data;
      user = publicUser;

      await redisService.cacheSet(cacheKey, user, 300); // 5 minutes
    }

    return res.json({
      success: true,
      data: user,
    });
  })
);

export default router;
