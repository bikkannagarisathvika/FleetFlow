
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";

import userRoutes from "./routes/userRoutes.js";
import vehicleRoutes from "./routes/vehicleRoutes.js";
import deliveryRoutes from "./routes/deliveryRoutes.js";
import Vehicle from "./models/Vehicle.js";
import User from "./models/User.js";

dotenv.config();

const app = express();
const server = http.createServer(app);

const CLIENT_URL =
  process.env.CLIENT_URL || "http://localhost:5173";

app.use(
  cors({
    origin: CLIENT_URL,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    credentials: true,
  })
);

app.use(express.json());

// REST API routes
app.use("/api/users", userRoutes);
app.use("/api/vehicles", vehicleRoutes);
app.use("/api/deliveries", deliveryRoutes);

// Socket.IO configuration
const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Socket.IO JWT authentication
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication token is required."));
    }

    if (!process.env.JWT_SECRET) {
      return next(new Error("JWT_SECRET is not configured."));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select("-password");

    if (!user || !user.isActive) {
      return next(new Error("User not found or account is inactive."));
    }

    socket.data.user = user;

    next();
  } catch (error) {
    console.error("Socket authentication failed:", error.message);
    next(new Error("Invalid or expired authentication token."));
  }
});

// Welcome route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to FleetFlow Backend!",
  });
});

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "FleetFlow API is running successfully",
    database:
      mongoose.connection.readyState === 1
        ? "Connected"
        : "Disconnected",
  });
});

// Authenticated Socket.IO connections
io.on("connection", async (socket) => {
  console.log(
    "Authenticated client connected:",
    socket.id,
    "User:",
    socket.data.user.name
  );

  try {
    const vehicles = await Vehicle.find(
      {},
      "registrationNumber vehicleName currentLocation status"
    );

    socket.emit("vehicles:locations", vehicles);
  } catch (error) {
    console.error(
      "Unable to fetch vehicle locations:",
      error.message
    );
  }

  // Receive vehicle location updates
  socket.on("vehicle:location:update", async (data) => {
    try {
      const { vehicleId, latitude, longitude } = data || {};

      if (
        !vehicleId ||
        !mongoose.Types.ObjectId.isValid(vehicleId) ||
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        socket.emit("vehicle:location:error", {
          message: "Invalid vehicle ID or location coordinates.",
        });
        return;
      }

      const vehicle = await Vehicle.findByIdAndUpdate(
        vehicleId,
        {
          $set: {
            "currentLocation.latitude": latitude,
            "currentLocation.longitude": longitude,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      ).select(
        "registrationNumber vehicleName currentLocation status"
      );

      if (!vehicle) {
        socket.emit("vehicle:location:error", {
          message: "Vehicle not found.",
        });
        return;
      }

      const locationUpdate = {
        _id: vehicle._id,
        registrationNumber: vehicle.registrationNumber,
        vehicleName: vehicle.vehicleName,
        currentLocation: vehicle.currentLocation,
        status: vehicle.status,
      };

      // Broadcast updated location to connected clients
      io.emit("vehicle:location:updated", locationUpdate);

      console.log(
        `Location updated: ${vehicle.registrationNumber}`,
        latitude,
        longitude
      );
    } catch (error) {
      console.error(
        "Location update failed:",
        error.message
      );

      socket.emit("vehicle:location:error", {
        message: "Unable to update vehicle location.",
      });
    }
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

// Server configuration
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is missing from the .env file");
    process.exit(1);
  }

  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET is missing from the .env file");
    process.exit(1);
  }

  const maxRetries = 5;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(
        `Connecting to MongoDB Atlas (attempt ${attempt}/${maxRetries})...`
      );

      await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 20000,
        connectTimeoutMS: 20000,
      });

      console.log("MongoDB connected successfully!");

      server.listen(PORT, () => {
        console.log(`FleetFlow server running on port ${PORT}`);
      });

      return;
    } catch (error) {
      console.error(
        "MongoDB connection failed:",
        error.message
      );

      if (attempt === maxRetries) {
        console.error("Maximum connection attempts reached.");
        process.exit(1);
      }

      console.log("Retrying in 5 seconds...");

      await new Promise((resolve) =>
        setTimeout(resolve, 5000)
      );
    }
  }
};

process.on("unhandledRejection", (error) => {
  console.error("Unhandled rejection:", error);
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is already in use.`);
  } else {
    console.error("Server error:", error);
  }

  process.exit(1);
});

process.on("SIGINT", async () => {
  console.log("\nShutting down FleetFlow server...");

  await mongoose.disconnect();

  server.close(() => {
    console.log("FleetFlow server stopped.");
    process.exit(0);
  });
});

startServer();
