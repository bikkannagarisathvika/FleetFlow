
import express from "express";
import mongoose from "mongoose";
import Delivery from "../models/Delivery.js";
import User from "../models/User.js";
import Vehicle from "../models/Vehicle.js";
import authMiddleware from "../middleware/authMiddleware.js";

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

// GET ALL DELIVERIES
router.get("/", async (req, res) => {
  try {
    const deliveries = await Delivery.find()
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
router.post("/", async (req, res) => {
  let reservedVehicleId = null;

  try {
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
      !trackingNumber?.trim() ||
      !customerName?.trim() ||
      !customerPhone?.trim() ||
      !pickupAddress?.trim() ||
      !deliveryAddress?.trim() ||
      !scheduledDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required delivery details",
      });
    }

    if (Boolean(driver) !== Boolean(vehicle)) {
      return res.status(400).json({
        success: false,
        message: "Please select both a driver and a vehicle",
      });
    }

    let deliveryStatus = "Pending";

    if (driver && vehicle) {
      if (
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
        return res.status(400).json({
          success: false,
          message: "Selected driver does not exist or is inactive",
        });
      }

      const reservedVehicle = await Vehicle.findOneAndUpdate(
        {
          _id: vehicle,
          status: "Available",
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
        scheduledDate,
        driver: driver || null,
        vehicle: vehicle || null,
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

    res.status(error.code === 11000 ? 409 : 400).json({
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

      if (selectedVehicle.status === "Available") {
        const reservedVehicle = await Vehicle.findOneAndUpdate(
          {
            _id: delivery.vehicle,
            status: "Available",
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
      } else if (selectedVehicle.status !== "In Use") {
        return res.status(409).json({
          success: false,
          message: "Vehicle is not available for delivery",
        });
      }
    }

    delivery.status = status;

    if (status === "Delivered") {
      delivery.deliveredAt = new Date();
    }

    try {
      await delivery.save();
    } catch (error) {
      if (newlyReservedVehicleId) {
        await Vehicle.updateOne(
          { _id: newlyReservedVehicleId, status: "In Use" },
          { $set: { status: "Available" } }
        );
      }

      throw error;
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

    res.status(500).json({
      success: false,
      message: "Failed to update delivery status",
    });
  }
});

export default router;
