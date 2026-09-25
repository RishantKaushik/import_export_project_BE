import { z } from "zod";

export const updateProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Product name is required")
    .max(150, "Product name is too long")
    .optional(),

  ratePerKg: z
    .number()
    .positive("Rate must be greater than 0")
    .max(999999999)
    .optional(),
});

export const updateProductStatusSchema = z.object({
  isActive: z.boolean(),
});

export type UpdateProductInput =
  z.infer<typeof updateProductSchema>;

export type UpdateProductStatusInput =
  z.infer<typeof updateProductStatusSchema>;