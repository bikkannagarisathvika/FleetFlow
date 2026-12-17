import dotenv from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import User from "./models/User.js";

const main = async () => {
  dotenv.config({ path: fileURLToPath(new URL("./.env", import.meta.url)) });

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const mongoUri = process.env.MONGODB_URI;

  if (!email) {
    console.error("Set ADMIN_EMAIL to the existing account's email.");
    process.exitCode = 1;
    return;
  }

  if (!mongoUri) {
    console.error("MONGODB_URI is not configured for the server.");
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(mongoUri);

    const user = await User.findOne({ email })
      .select("_id role isActive")
      .lean();

    if (!user) {
      console.error("No account matched ADMIN_EMAIL; no changes were made.");
      process.exitCode = 1;
      return;
    }

    if (!user.isActive) {
      console.error("The matching account is inactive; no changes were made.");
      process.exitCode = 1;
      return;
    }

    if (user.role === "admin") {
      console.log("The matching account is already an admin; no changes were made.");
      return;
    }

    const result = await User.updateOne(
      { _id: user._id, role: user.role, isActive: true },
      { $set: { role: "admin" } },
      { runValidators: true, timestamps: false }
    );

    if (result.modifiedCount !== 1) {
      console.error(
        "The account changed during promotion; no role was updated. Please check and retry."
      );
      process.exitCode = 1;
      return;
    }

    console.log("The matching account was promoted to admin.");
    console.log("Sign out and sign back in to refresh the client role.");
  } catch {
    console.error(
      "Promotion failed. Check database availability and configuration; no credentials were printed."
    );
    process.exitCode = 1;
  } finally {
    try {
      await mongoose.disconnect();
    } catch {
      console.error("The database connection could not be closed cleanly.");
      process.exitCode = 1;
    }
  }
};

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  main();
}
