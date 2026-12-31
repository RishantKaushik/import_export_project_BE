import rateLimit, { ipKeyGenerator } from "express-rate-limit";

const WINDOW_MS = 15 * 60 * 1000;

const failedLogins = {
  windowMs: WINDOW_MS,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many failed logins. Please try again in 15 minutes."
  }
};

/*
 * Counts are kept in memory, per API process. If the API ever runs as
 * several processes, use a shared store.
 */

/** Stops guessing the password of one account. */
export const accountLoginLimit = rateLimit({
  ...failedLogins,
  limit: 10,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip ?? "")}|${String(req.body?.username ?? "")
      .trim()
      .toLowerCase()}`
});

/** Stops trying many accounts. High enough for a shared office network. */
export const addressLoginLimit = rateLimit({
  ...failedLogins,
  limit: 100
});
