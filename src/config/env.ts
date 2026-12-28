import dotenv from "dotenv";

dotenv.config();

const requiredEnv = [
  "DATABASE_URL",
  "JWT_SECRET"
];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    throw new Error(
      `Missing required environment variable: ${key}`
    );
  }
}

/*
 * Whoever knows the JWT secret can sign in as any user, so a short or
 * example value must never reach production.
 */
const jwtSecret = process.env.JWT_SECRET!;

if (
  jwtSecret.length < 32 ||
  /change|secret|example|your[-_ ]/i.test(jwtSecret)
) {
  const message =
    "JWT_SECRET is too short or looks like a placeholder. " +
    "Use at least 32 random characters.";

  if (process.env.NODE_ENV === "production") {
    throw new Error(message);
  }

  console.warn(`Warning: ${message}`);
}

const trustProxy = Number(process.env.TRUST_PROXY || 0);

if (!Number.isInteger(trustProxy) || trustProxy < 0) {
  throw new Error("TRUST_PROXY must be 0 or a positive whole number");
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",

  port: Number(process.env.PORT || 3000),

  databaseUrl: process.env.DATABASE_URL!,

  jwtSecret,

  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",
  corsOrigins: (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  trustProxy
};