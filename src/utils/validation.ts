import { z } from "zod";

import { AppError } from "./app-error";

/** Largest value a PostgreSQL integer id can hold. */
const MAX_ID = 2_147_483_647;

/** Reads a positive integer id from a URL or query value. */
export const parseId = (
  value: unknown,
  label: string
): number => {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0 || id > MAX_ID) {
    throw new AppError(400, `Invalid ${label}`);
  }

  return id;
};

export const idSchema = z.number().int().positive().max(MAX_ID);

const hasMaxDecimals = (places: number) => (value: number) => {
  const factor = 10 ** places;

  return Math.round(value * factor) / factor === value;
};

/** Weights are stored with 3 decimals, so 0.001 kg is the smallest. */
export const weightSchema = z
  .number()
  .min(0.001, "Weight must be at least 0.001 kg")
  .max(999999)
  .refine(
    hasMaxDecimals(3),
    "Weight can have at most 3 decimal places"
  );

/** Rates are stored with 2 decimals. */
export const rateSchema = z
  .number()
  .min(0.01, "Rate must be at least 0.01")
  .max(999999999)
  .refine(
    hasMaxDecimals(2),
    "Rate can have at most 2 decimal places"
  );

/**
 * Optional text field. Forms send "" for a field left blank, which means
 * "no value", so it becomes null instead of failing the format check.
 */
export const optionalText = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === ""
        ? null
        : value,
    schema.nullable().optional()
  );

/** Amounts are stored with 2 decimals. */
export const moneySchema = z
  .number()
  .min(0.01, "Amount must be at least 0.01")
  .max(999999999999)
  .refine(
    hasMaxDecimals(2),
    "Amount can have at most 2 decimal places"
  );

/** A calendar date such as 2026-12-28, without a time. */
export const dateSchema = z.iso
  .date("Enter a valid date")
  .transform((value) => new Date(value));

export const gstNoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^\d{2}[A-Z0-9]{13}$/,
    "GST number must have 15 characters and start with the state code"
  );

export const mobileSchema = z.string().trim().max(20);
