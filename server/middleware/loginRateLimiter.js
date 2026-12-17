const DEFAULT_LIMIT = 10;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 1000;

const createAttemptStore = () => {
  const attempts = new Map();
  let lastCleanupAt = 0;

  const cleanupExpired = (now) => {
    if (now - lastCleanupAt < CLEANUP_INTERVAL_MS) return;

    for (const [key, bucket] of attempts) {
      if (bucket.resetAt <= now) {
        attempts.delete(key);
      }
    }

    lastCleanupAt = now;
  };

  return {
    get(key, now) {
      cleanupExpired(now);
      const bucket = attempts.get(key);

      if (bucket && bucket.resetAt <= now) {
        attempts.delete(key);
        return null;
      }

      return bucket || null;
    },
    increment(key, now, windowMs) {
      const bucket = this.get(key, now);

      if (bucket) {
        bucket.count += 1;
      } else {
        attempts.set(key, { count: 1, resetAt: now + windowMs });
      }
    },
  };
};

export const createLoginRateLimiter = ({
  limit = DEFAULT_LIMIT,
  windowMs = DEFAULT_WINDOW_MS,
  now = Date.now,
} = {}) => {
  const ipAttempts = createAttemptStore();
  const accountAttempts = createAttemptStore();

  return (req, res, next) => {
    const currentTime = now();
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const ipKey = `ip:${ip}`;
    const accountKey = `account:${email}`;
    const ipBucket = ipAttempts.get(ipKey, currentTime);
    const accountBucket = accountAttempts.get(accountKey, currentTime);

    if (
      (ipBucket && ipBucket.count >= limit) ||
      (accountBucket && accountBucket.count >= limit)
    ) {
      const resetAt = Math.max(
        ipBucket?.count >= limit ? ipBucket.resetAt : 0,
        accountBucket?.count >= limit ? accountBucket.resetAt : 0
      );
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((resetAt - currentTime) / 1000)
      );

      res.set("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        message: "Too many login attempts. Please try again later.",
      });
    }

    ipAttempts.increment(ipKey, currentTime, windowMs);
    accountAttempts.increment(accountKey, currentTime, windowMs);
    next();
  };
};

const loginRateLimiter = createLoginRateLimiter();

export default loginRateLimiter;
