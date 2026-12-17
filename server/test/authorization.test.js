import test from "node:test";
import assert from "node:assert/strict";

import authMiddleware from "../middleware/authMiddleware.js";
import { createLoginRateLimiter } from "../middleware/loginRateLimiter.js";
import requireRole from "../middleware/requireRole.js";
import {
  getDriverDeliveryStatusAuthorization,
  isVehicleAvailableForDelivery,
  isVehicleDriverAssignmentConsistent,
} from "../routes/deliveryRoutes.js";

const createResponse = () => {
  const response = {
    statusCode: 200,
    body: undefined,
    headers: {},
  };

  response.set = (name, value) => {
    response.headers[name] = value;
    return response;
  };
  response.status = (statusCode) => {
    response.statusCode = statusCode;
    return response;
  };
  response.json = (body) => {
    response.body = body;
    return response;
  };

  return response;
};

const runLoginLimiter = (limiter, email, ip) => {
  const req = { body: { email }, ip };
  const res = createResponse();
  let nextCalled = false;

  limiter(req, res, () => {
    nextCalled = true;
  });

  return { res, nextCalled };
};

test("authentication rejects a request without a Bearer token", async () => {
  const req = { headers: {} };
  const res = createResponse();
  let nextCalled = false;

  await authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
});

test("authentication rejects an invalid JWT", async () => {
  process.env.JWT_SECRET = "authorization-test-secret";

  const req = {
    headers: { authorization: "Bearer invalid-token" },
  };
  const res = createResponse();
  let nextCalled = false;

  await authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
});

test("vehicle management allows admins but rejects drivers", () => {
  const adminGuard = requireRole("admin");
  const adminResponse = createResponse();
  let adminNextCalled = false;

  adminGuard(
    { user: { role: "admin" } },
    adminResponse,
    () => {
      adminNextCalled = true;
    }
  );

  assert.equal(adminNextCalled, true);

  const driverGuard = requireRole("admin");
  const driverResponse = createResponse();
  let driverNextCalled = false;

  driverGuard(
    { user: { role: "driver" } },
    driverResponse,
    () => {
      driverNextCalled = true;
    }
  );

  assert.equal(driverNextCalled, false);
  assert.equal(driverResponse.statusCode, 403);
});

test("delivery creation is restricted to admins", () => {
  const adminGuard = requireRole("admin");
  const adminResponse = createResponse();
  let adminNextCalled = false;

  adminGuard(
    { user: { role: "admin" } },
    adminResponse,
    () => {
      adminNextCalled = true;
    }
  );

  assert.equal(adminNextCalled, true);

  const driverGuard = requireRole("admin");
  const driverResponse = createResponse();
  let driverNextCalled = false;

  driverGuard(
    { user: { role: "driver" } },
    driverResponse,
    () => {
      driverNextCalled = true;
    }
  );

  assert.equal(driverNextCalled, false);
  assert.equal(driverResponse.statusCode, 403);
});

test("delivery status updates reject a driver assigned to a different delivery", () => {
  const result = getDriverDeliveryStatusAuthorization(
    { _id: "delivery-1", driver: "driver-1", status: "Assigned" },
    { _id: "driver-2", role: "driver" },
    "Picked Up"
  );

  assert.equal(result.allowed, false);
  assert.equal(result.statusCode, 403);
});

test("delivery status updates enforce the driver's forward status sequence", () => {
  const delivery = {
    _id: "delivery-1",
    driver: "driver-1",
    status: "Assigned",
  };
  const driver = { _id: "driver-1", role: "driver" };

  assert.equal(
    getDriverDeliveryStatusAuthorization(delivery, driver, "Picked Up").allowed,
    true
  );

  const skippedTransition =
    getDriverDeliveryStatusAuthorization(delivery, driver, "Delivered");

  assert.equal(skippedTransition.allowed, false);
  assert.equal(skippedTransition.statusCode, 400);
});

test("delivery assignment must match a vehicle's assigned driver", () => {
  assert.equal(
    isVehicleDriverAssignmentConsistent(
      { assignedDriver: "driver-1" },
      "driver-1"
    ),
    true
  );
  assert.equal(
    isVehicleDriverAssignmentConsistent(
      { assignedDriver: "driver-1" },
      "driver-2"
    ),
    false
  );
  assert.equal(
    isVehicleDriverAssignmentConsistent({ assignedDriver: null }, "driver-2"),
    true
  );
});

test("in-use vehicles can only be reused by an already-active delivery", () => {
  assert.equal(isVehicleAvailableForDelivery("Available", "Pending"), true);
  assert.equal(isVehicleAvailableForDelivery("In Use", "Assigned"), true);
  assert.equal(isVehicleAvailableForDelivery("In Use", "Pending"), false);
  assert.equal(isVehicleAvailableForDelivery("Maintenance", "Assigned"), false);
});

test("login rate limiter blocks excess attempts from one IP", () => {
  let currentTime = 1_000;
  const limiter = createLoginRateLimiter({
    limit: 2,
    windowMs: 60_000,
    now: () => currentTime,
  });

  assert.equal(runLoginLimiter(limiter, "one@example.com", "192.0.2.1").nextCalled, true);
  assert.equal(runLoginLimiter(limiter, "two@example.com", "192.0.2.1").nextCalled, true);

  const blocked = runLoginLimiter(limiter, "three@example.com", "192.0.2.1");

  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.res.statusCode, 429);
  assert.equal(blocked.res.headers["Retry-After"], "60");

  currentTime += 60_001;
  assert.equal(runLoginLimiter(limiter, "three@example.com", "192.0.2.1").nextCalled, true);
});

test("login rate limiter blocks the same normalized account across IPs", () => {
  const limiter = createLoginRateLimiter({
    limit: 2,
    windowMs: 60_000,
    now: () => 1_000,
  });

  assert.equal(runLoginLimiter(limiter, "User@example.com", "192.0.2.1").nextCalled, true);
  assert.equal(runLoginLimiter(limiter, " user@EXAMPLE.com ", "192.0.2.2").nextCalled, true);

  const blocked = runLoginLimiter(limiter, "USER@example.com", "192.0.2.3");

  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.res.statusCode, 429);
});
