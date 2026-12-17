
import express from "express";
import mongoose from "mongoose";
import Vehicle from "../models/Vehicle.js";
import Delivery from "../models/Delivery.js";
import User from "../models/User.js";
import authMiddleware from "../middleware/authMiddleware.js";
import requireRole from "../middleware/requireRole.js";

const router = express.Router();

// Protect all vehicle routes
router.use(authMiddleware);

// Validate whether the selected driver exists and is active
async function validateDriver(driverId) {
  if (!driverId) return null;

  if (!mongoose.Types.ObjectId.isValid(driverId)) {
    return null;
  }

  const driver = await User.findOne({
    _id: driverId,
    role: "driver",
    isActive: true,
  });

  return driver;
}

// GET ALL VEHICLES
router.get("/", async (req, res) => {
  try {
    const filter = {};

    if (req.user.role === "driver") {
      const activeDeliveryVehicles = await Delivery.distinct("vehicle", {
        driver: req.user._id,
        status: { $in: ["Assigned", "Picked Up", "In Transit"] },
      });

      filter.$or = [
        { assignedDriver: req.user._id },
        { _id: { $in: activeDeliveryVehicles } },
      ];
    }

    const vehicleQuery = Vehicle.find(filter);

    if (req.user.role === "admin") {
      vehicleQuery.populate("assignedDriver", "name email phone");
    } else {
      vehicleQuery.select("-assignedDriver");
    }

    const vehicles = await vehicleQuery;

    res.status(200).json({
      success: true,
      count: vehicles.length,
      vehicles,
    });
  } catch (error) {
    console.error("Fetch vehicles error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to fetch vehicles",
    });
  }
});

// ADD VEHICLE
router.post("/", requireRole("admin"), async (req, res) => {
  try {
    const {
      registrationNumber,
      vehicleName,
      vehicleType,
      capacity,
      assignedDriver,
    } = req.body;

    if (
      !registrationNumber?.trim() ||
      !vehicleName?.trim() ||
      !vehicleType ||
      capacity == null ||
      Number(capacity) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid vehicle details",
      });
    }

    if (assignedDriver) {
      const driver = await validateDriver(assignedDriver);

      if (!driver) {
        return res.status(400).json({
          success: false,
          message: "Selected driver does not exist or is inactive",
        });
      }
    }

    const vehicle = await Vehicle.create({
      registrationNumber: registrationNumber.trim().toUpperCase(),
      vehicleName: vehicleName.trim(),
      vehicleType,
      capacity: Number(capacity),
      assignedDriver: assignedDriver || null,
    });

    const populatedVehicle = await Vehicle.findById(vehicle._id)
      .populate("assignedDriver", "name email phone");

    res.status(201).json({
      success: true,
      message: "Vehicle added successfully",
      vehicle: populatedVehicle,
    });
  } catch (error) {
    console.error("Add vehicle error:", error.message);

    res.status(error.code === 11000 ? 409 : 400).json({
      success: false,
      message:
        error.code === 11000
          ? "Registration number already exists"
          : "Failed to add vehicle",
    });
  }
});

// UPDATE VEHICLE
router.put("/:id", requireRole("admin"), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid vehicle ID",
      });
    }

    const updateData = { ...req.body };
    const protectsAssignment =
      Object.prototype.hasOwnProperty.call(updateData, "assignedDriver") ||
      updateData.status !== undefined;
    let updateFilter = { _id: req.params.id };

    if (protectsAssignment) {
      const currentVehicle = await Vehicle.findById(req.params.id);

      if (!currentVehicle) {
        return res.status(404).json({
          success: false,
          message: "Vehicle not found",
        });
      }

      updateFilter = {
        ...updateFilter,
        status: currentVehicle.status,
        assignedDriver: currentVehicle.assignedDriver || null,
      };
    }

    if (Object.prototype.hasOwnProperty.call(updateData, "assignedDriver")) {
      if (updateData.assignedDriver) {
        const driver = await validateDriver(updateData.assignedDriver);

        if (!driver) {
          return res.status(400).json({
            success: false,
            message: "Selected driver does not exist or is inactive",
          });
        }
      } else {
        updateData.assignedDriver = null;
      }
    }

    if (updateData.capacity !== undefined) {
      updateData.capacity = Number(updateData.capacity);

      if (!Number.isFinite(updateData.capacity) || updateData.capacity <= 0) {
        return res.status(400).json({
          success: false,
          message: "Capacity must be greater than zero",
        });
      }
    }

    if (
      updateData.assignedDriver ||
      (updateData.status !== undefined &&
        updateData.status !== updateFilter.status)
    ) {
      const activeDelivery = await Delivery.findOne({
        vehicle: req.params.id,
        status: { $in: ["Assigned", "Picked Up", "In Transit"] },
      });

      if (
        activeDelivery &&
        ((updateData.assignedDriver &&
          String(activeDelivery.driver) !== String(updateData.assignedDriver)) ||
          (updateData.status !== undefined &&
            updateData.status !== updateFilter.status))
      ) {
        return res.status(409).json({
          success: false,
          message: "Vehicle assignment cannot conflict with an active delivery",
        });
      }
    }

    if (
      updateData.status !== undefined &&
      updateData.status !== updateFilter.status &&
      updateFilter.status === "In Use"
    ) {
      return res.status(409).json({
        success: false,
        message: "Vehicle status is reserved by the delivery lifecycle",
      });
    }

    if (updateData.registrationNumber) {
      updateData.registrationNumber =
        updateData.registrationNumber.trim().toUpperCase();
    }

    if (updateData.vehicleName) {
      updateData.vehicleName = updateData.vehicleName.trim();
    }

    const vehicle = await Vehicle.findOneAndUpdate(
      updateFilter,
      updateData,
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).populate("assignedDriver", "name email phone");

    if (!vehicle) {
      return res.status(protectsAssignment ? 409 : 404).json({
        success: false,
        message: protectsAssignment
          ? "Vehicle assignment changed during the update; please try again"
          : "Vehicle not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Vehicle updated successfully",
      vehicle,
    });
  } catch (error) {
    console.error("Update vehicle error:", error.message);

    res.status(error.code === 11000 ? 409 : 400).json({
      success: false,
      message:
        error.code === 11000
          ? "Registration number already exists"
          : "Invalid vehicle details, driver, or ID",
    });
  }
});

// DELETE VEHICLE
router.delete("/:id", requireRole("admin"), async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid vehicle ID",
      });
    }

    const vehicle = await Vehicle.findById(req.params.id);

    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: "Vehicle not found",
      });
    }

    // Do not delete a vehicle assigned to an active delivery
    const activeDelivery = await Delivery.findOne({
      vehicle: vehicle._id,
      status: { $in: ["Assigned", "Picked Up", "In Transit"] },
    });

    if (activeDelivery) {
      return res.status(409).json({
        success: false,
        message: "Cannot delete a vehicle assigned to an active delivery",
      });
    }

    const deletedVehicle = await Vehicle.findOneAndDelete({
      _id: req.params.id,
      status: vehicle.status,
    });

    if (!deletedVehicle) {
      return res.status(409).json({
        success: false,
        message: "Vehicle changed while being deleted; please try again",
      });
    }

    res.status(200).json({
      success: true,
      message: "Vehicle deleted successfully",
    });
  } catch (error) {
    console.error("Delete vehicle error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to delete vehicle",
    });
  }
});

export default router;
