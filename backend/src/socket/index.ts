import { Server as SocketIOServer } from "socket.io";
import { logger } from "../utils/logger";

export function initializeSocketHandlers(io: SocketIOServer) {
  io.on("connection", (socket) => {
    logger.info(`User connected: ${socket.id}`);

    // Handle user joining
    socket.on("join", (data) => {
      const { userId } = data;
      (socket as any).userId = userId;
      logger.info(`User ${userId} joined with socket ${socket.id}`);
    });

    // Handle joining ride chat
    socket.on("join_ride_chat", (data) => {
      const { rideId } = data;
      socket.join(`ride_${rideId}`);
      logger.info(`User ${(socket as any).userId} joined ride chat: ${rideId}`);
    });

    // Handle leaving ride chat
    socket.on("leave_ride_chat", (data) => {
      const { rideId } = data;
      socket.leave(`ride_${rideId}`);
      logger.info(`User ${(socket as any).userId} left ride chat: ${rideId}`);
    });

    // Handle sending messages
    socket.on("send_message", (messageData) => {
      const message = {
        id: Date.now().toString(),
        ...messageData,
        timestamp: new Date(),
      };

      // Broadcast to all users in the ride chat
      io.to(`ride_${messageData.rideId}`).emit("new_message", message);
      logger.info(
        `Message sent in ride ${messageData.rideId}: ${message.message}`
      );
    });

    // Handle ride requests
    socket.on("send_ride_request", (requestData) => {
      const request = {
        id: Date.now().toString(),
        ...requestData,
        status: "pending",
        timestamp: new Date(),
      };

      // Send to ride owner
      socket.to(`ride_${requestData.rideId}`).emit("ride_request", request);
      logger.info(`Ride request sent for ride ${requestData.rideId}`);
    });

    // Handle accepting ride requests
    socket.on("accept_ride_request", (data) => {
      const { requestId, rideId } = data;

      io.emit("ride_request_response", {
        requestId,
        status: "accepted",
        rideId,
      });

      logger.info(`Ride request ${requestId} accepted`);
    });

    // Handle rejecting ride requests
    socket.on("reject_ride_request", (data) => {
      const { requestId, rideId } = data;

      io.emit("ride_request_response", {
        requestId,
        status: "rejected",
        rideId,
      });

      logger.info(`Ride request ${requestId} rejected`);
    });

    // Handle disconnection
    socket.on("disconnect", () => {
      logger.info(`User ${(socket as any).userId} disconnected`);
    });
  });
}
