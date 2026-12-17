
import express from "express";
import mongoose from "mongoose";
import Delivery from "../models/Delivery.js";
import User from "../models/User.js";
import Vehicle from "../models/Vehicle.js";
import authMiddleware from "../middleware/authMiddleware.js";
import requireRole from "../middleware/requireRole.js";

const router = express.Router();

// Protect all delivery routes
router.use(authMiddleware);

const ACTIVE_STATUSES = ["Assigned", "Picked Up", "In Transit"];

const ALLOWED_STATUSES = [
  "Pending",
  "Assigned",
  "Picked Up",
  "In Transit",
  "Delivered",
  "Cancelled",
];

const DRIVER_STATUS_TRANSITIONS = {
  Assigned: "Picked Up",
  "Picked Up": "In Transit",
  "In Transit": "Delivered",
};

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;

const getErrorStatus = (error) => {
  if (error.code === 11000) return 409;
  if (["CastError", "ValidationError"].includes(error.name)) return 400;
  return 500;
};

export const getDriverDeliveryStatusAuthorization = (
  delivery,
  user,
  status
) => {
  if (user.role !== "driver") {
    return { allowed: true };
  }

  if (String(delivery.driver) !== String(user._id)) {
    return {
      allowed: false,
      statusCode: 403,
      message: "You can only update deliveries assigned to you.",
    };
  }

  if (
    status !== delivery.status &&
    DRIVER_STATUS_TRANSITIONS[delivery.status] !== status
  ) {
    return {
      allowed: false,
      statusCode: 400,
      message: "Delivery status must follow the assigned delivery progression.",
    };
  }

  return { allowed: true };
};

export const isVehicleDriverAssignmentConsistent = (vehicle, driverId) =>
  !vehicle.assignedDriver ||
  String(vehicle.assignedDriver) === String(driverId);

export const isVehicleAvailableForDelivery = (vehicleStatus, deliveryStatus) =>
  vehicleStatus === "Available" ||
  (vehicleStatus === "In Use" && ACTIVE_STATUSES.includes(deliveryStatus));

// GET ALL DELIVERIES
router.get("/", async (req, res) => {
  try {
    let filter;

    if (req.user.role === "admin") {
      filter = {};
    } else if (req.user.role === "driver") {
      filter = { driver: req.user._id };
    } else {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view deliveries.",
      });
    }

    const deliveries = await Delivery.find(filter)
      .populate("driver", "name email phone")
      .populate("vehicle", "registrationNumber vehicleName vehicleType");

    res.status(200).json({
      success: true,
      count: deliveries.length,
      deliveries,
    });
  } catch (error) {
    console.error("Fetch deliveries error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to fetch deliveries",
    });
  }
});

// CREATE DELIVERY
router.post("/", requireRole("admin"), async (req, res) => {
  let reservedVehicleId = null;

  try {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid delivery details",
      });
    }

    const {
      trackingNumber,
      customerName,
      customerPhone,
      pickupAddress,
      deliveryAddress,
      scheduledDate,
      driver,
      vehicle,
    } = req.body;

    if (
      ![
        trackingNumber,
        customerName,
        customerPhone,
        pickupAddress,
        deliveryAddress,
      ].every(isNonEmptyString) ||
      !isNonEmptyString(scheduledDate) ||
      Number.isNaN(new Date(scheduledDate).getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required delivery details",
      });
    }

    const hasDriver = driver !== undefined && driver !== null && driver !== "";
    const hasVehicle =
      vehicle !== undefined && vehicle !== null && vehicle !== "";

    if (hasDriver !== hasVehicle) {
      return res.status(400).json({
        success: false,
        message: "Please select both a driver and a vehicle",
      });
    }

    let deliveryStatus = "Pending";

    if (hasDriver && hasVehicle) {
      if (
        typeof driver !== "string" ||
        typeof vehicle !== "string" ||
        !mongoose.isValidObjectId(driver) ||
        !mongoose.isValidObjectId(vehicle)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid driver or vehicle ID",
        });
      }

      const selectedDriver = await User.findOne({
        _id: driver,
        role: "driver",
        isActive: true,
      });

      if (!selectedDriver) {
        return res.status(404).json({
          success: false,
          message: "Selected driver does not exist or is inactive",
        });
      }

      const selectedVehicle = await Vehicle.findById(vehicle);

      if (!selectedVehicle) {
        return res.status(404).json({
          success: false,
          message: "Selected vehicle does not exist",
        });
      }

      if (!isVehicleDriverAssignmentConsistent(selectedVehicle, driver)) {
        return res.status(409).json({
          success: false,
          message: "Selected driver does not match the vehicle assignment",
        });
      }

      const reservedVehicle = await Vehicle.findOneAndUpdate(
        {
          _id: vehicle,
          status: "Available",
          assignedDriver: selectedVehicle.assignedDriver || null,
        },
        {
          $set: { status: "In Use" },
        },
        {
          returnDocument: "after",
        }
      );

      if (!reservedVehicle) {
        return res.status(409).json({
          success: false,
          message: "Selected vehicle is unavailable or already assigned",
        });
      }

      reservedVehicleId = reservedVehicle._id;
      deliveryStatus = "Assigned";
    }

    let delivery;

    try {
      delivery = await Delivery.create({
        trackingNumber: trackingNumber.trim(),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        pickupAddress: pickupAddress.trim(),
        deliveryAddress: deliveryAddress.trim(),
        scheduledDate: new Date(scheduledDate),
        driver: hasDriver ? driver : null,
        vehicle: hasVehicle ? vehicle : null,
        status: deliveryStatus,
      });
    } catch (error) {
      if (reservedVehicleId) {
        await Vehicle.updateOne(
          { _id: reservedVehicleId, status: "In Use" },
          { $set: { status: "Available" } }
        );
      }

      throw error;
    }

    const populatedDelivery = await Delivery.findById(delivery._id)
      .populate("driver", "name email phone")
      .populate("vehicle", "registrationNumber vehicleName vehicleType");

    res.status(201).json({
      success: true,
      message: "Delivery created successfully",
      delivery: populatedDelivery,
    });
  } catch (error) {
    console.error("Create delivery error:", error.message);

    const statusCode = getErrorStatus(error);

    res.status(statusCode).json({
      success: false,
      message:
        error.code === 11000
          ? "Tracking number already exists"
          : "Failed to create delivery",
    });
  }
});

// UPDATE DELIVERY STATUS
router.patch("/:id/status", async (req, res) => {
  let newlyReservedVehicleId = null;

  try {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a delivery status",
      });
    }

    const unexpectedFields = Object.keys(req.body).filter(
      (field) => field !== "status"
    );

    if (unexpectedFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Only the delivery status can be updated through this endpoint",
      });
    }

    const { status } = req.body;

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid delivery status",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid delivery ID",
      });
    }

    const delivery = await Delivery.findById(req.params.id);

    if (!delivery) {
      return res.status(404).json({
        success: false,
        message: "Delivery not found",
      });
    }

    if (req.user.role === "driver") {
      const authorization = getDriverDeliveryStatusAuthorization(
        delivery,
        req.user,
        status
      );

      if (!authorization.allowed) {
        return res.status(authorization.statusCode).json({
          success: false,
          message: authorization.message,
        });
      }
    }

    const willBeActive = ACTIVE_STATUSES.includes(status);

    if (willBeActive && (!delivery.driver || !delivery.vehicle)) {
      return res.status(400).json({
        success: false,
        message: "Assign a driver and vehicle before activating this delivery",
      });
    }

    if (willBeActive && delivery.vehicle) {
      const otherActiveDelivery = await Delivery.findOne({
        _id: { $ne: delivery._id },
        vehicle: delivery.vehicle,
        status: { $in: ACTIVE_STATUSES },
      });

      if (otherActiveDelivery) {
        return res.status(409).json({
          success: false,
          message: "This vehicle is already assigned to another active delivery",
        });
      }

      const selectedVehicle = await Vehicle.findById(delivery.vehicle);

      if (!selectedVehicle) {
        return res.status(404).json({
          success: false,
          message: "Assigned vehicle not found",
        });
      }

      if (
        !isVehicleDriverAssignmentConsistent(
          selectedVehicle,
          delivery.driver
        )
      ) {
        return res.status(409).json({
          success: false,
          message: "Assigned driver does not match the vehicle assignment",
        });
      }

      if (
        !isVehicleAvailableForDelivery(
          selectedVehicle.status,
          delivery.status
        )
      ) {
        return res.status(409).json({
          success: false,
          message: "Vehicle is not available for delivery",
        });
      }

      if (selectedVehicle.status === "Available") {
        const reservedVehicle = await Vehicle.findOneAndUpdate(
          {
            _id: delivery.vehicle,
            status: "Available",
            assignedDriver: selectedVehicle.assignedDriver || null,
          },
          {
            $set: { status: "In Use" },
          },
          {
            returnDocument: "after",
          }
        );

        if (!reservedVehicle) {
          return res.status(409).json({
            success: false,
            message: "Vehicle is no longer available",
          });
        }

        newlyReservedVehicleId = reservedVehicle._id;
      }
    }

    const deliveryUpdate = { status };
    if (status === "Delivered") {
      deliveryUpdate.deliveredAt = new Date();
    }

    let statusUpdated;

    try {
      statusUpdated = await Delivery.findOneAndUpdate(
        { _id: delivery._id, status: delivery.status },
        { $set: deliveryUpdate },
        { returnDocument: "after", runValidators: true }
      );
    } catch (error) {
      if (newlyReservedVehicleId) {
        await Vehicle.updateOne(
          { _id: newlyReservedVehicleId, status: "In Use" },
          { $set: { status: "Available" } }
        );
      }

      throw error;
    }

    if (!statusUpdated) {
      if (newlyReservedVehicleId) {
        await Vehicle.updateOne(
          { _id: newlyReservedVehicleId, status: "In Use" },
          { $set: { status: "Available" } }
        );
      }

      return res.status(409).json({
        success: false,
        message: "Delivery status changed during the update; please try again",
      });
    }

    if (!willBeActive && delivery.vehicle) {
      const otherActiveDelivery = await Delivery.findOne({
        _id: { $ne: delivery._id },
        vehicle: delivery.vehicle,
        status: { $in: ACTIVE_STATUSES },
      });

      if (!otherActiveDelivery) {
        await Vehicle.updateOne(
          {
            _id: delivery.vehicle,
            status: "In Use",
          },
          {
            $set: { status: "Available" },
          }
        );
      }
    }

    const updatedDelivery = await Delivery.findById(delivery._id)
      .populate("driver", "name email phone")
      .populate("vehicle", "registrationNumber vehicleName vehicleType");

    res.status(200).json({
      success: true,
      message: "Delivery status updated successfully",
      delivery: updatedDelivery,
    });
  } catch (error) {
    console.error("Update delivery error:", error.message);

    res.status(getErrorStatus(error)).json({
      success: false,
      message: "Failed to update delivery status",
    });
  }
});

export default router;
