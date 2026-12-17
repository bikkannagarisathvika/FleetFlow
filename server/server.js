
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
import Delivery from "./models/Delivery.js";

dotenv.config();

const app = express();
const server = http.createServer(app);

const CLIENT_URL =
  process.env.CLIENT_URL || "http://localhost:5173";

const ACTIVE_DELIVERY_STATUSES = ["Assigned", "Picked Up", "In Transit"];

const getSocketVehicleFilter = async (user) => {
  if (user.role === "admin") {
    return {};
  }

  if (user.role !== "driver") {
    throw new Error("User role is not authorized for vehicle locations.");
  }

  const deliveryVehicles = await Delivery.distinct("vehicle", {
    driver: user._id,
    status: { $in: ACTIVE_DELIVERY_STATUSES },
  });

  return {
    $or: [
      { assignedDriver: user._id },
      { _id: { $in: deliveryVehicles } },
    ],
  };
};

const getAuthorizedSocketUser = async (socket) => {
  const user = await User.findById(socket.data.userId).select("-password");

  if (!user || !user.isActive || !["admin", "driver"].includes(user.role)) {
    socket.disconnect(true);
    return null;
  }

  socket.data.user = user;
  await socket.join(`user:${user._id}`);

  return user;
};

const emitLocationUpdateToAuthorizedUsers = async (vehicle, locationUpdate) => {
  const activeDeliveryDrivers = await Delivery.distinct("driver", {
    vehicle: vehicle._id,
    status: { $in: ACTIVE_DELIVERY_STATUSES },
  });
  const eligibleDriverIds = new Set(
    [
      vehicle.assignedDriver?.toString(),
      ...activeDeliveryDrivers.map((driverId) => driverId.toString()),
    ].filter(Boolean)
  );
  const admins = await User.find({ role: "admin", isActive: true }).select("_id");
  const recipientIds = new Set([
    ...eligibleDriverIds,
    ...admins.map((admin) => admin._id.toString()),
  ]);

  for (const recipientId of recipientIds) {
    const recipientSockets = await io.in(`user:${recipientId}`).fetchSockets();

    for (const recipientSocket of recipientSockets) {
      const user = await getAuthorizedSocketUser(recipientSocket);

      if (
        user &&
        (user.role === "admin" || eligibleDriverIds.has(user._id.toString()))
      ) {
        recipientSocket.emit("vehicle:location:updated", locationUpdate);
      }
    }
  }
};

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

    if (!["admin", "driver"].includes(user.role)) {
      return next(new Error("User role is not authorized."));
    }

    socket.data.userId = user._id.toString();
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
  let user;

  try {
    user = await getAuthorizedSocketUser(socket);
  } catch (error) {
    console.error("Unable to revalidate socket user:", error.message);
    socket.disconnect(true);
    return;
  }

  if (!user) return;

  console.log(
    "Authenticated client connected:",
    socket.id,
    "User:",
    user.name
  );

  try {
    const vehicleFilter = await getSocketVehicleFilter(user);
    const vehicles = await Vehicle.find(
      vehicleFilter,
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
      const user = await getAuthorizedSocketUser(socket);

      if (!user) return;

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

      const isAdmin = user.role === "admin";
      const accessFilter = await getSocketVehicleFilter(user);
      accessFilter._id = vehicleId;
      const vehicle = await Vehicle.findOneAndUpdate(
        accessFilter,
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
        "registrationNumber vehicleName currentLocation status assignedDriver"
      );

      if (!vehicle && !isAdmin) {
        socket.emit("vehicle:location:error", {
          message: "You can only update locations for vehicles assigned to you.",
        });
        return;
      }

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

      await emitLocationUpdateToAuthorizedUsers(vehicle, locationUpdate);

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
