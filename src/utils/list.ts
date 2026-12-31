import { z } from "zod";

/** Query values that every paged list accepts. */
export const listQuery = z.object({
  page: z.coerce.number().int().positive().max(1_000_000).default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .default(20)
    .transform((limit) => Math.min(limit, 500)),
  search: z.string().trim().max(100).optional()
});

export type ListQuery = z.infer<typeof listQuery>;

/** "true" and "false" in a URL. */
export const queryFlag = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .optional();

export const pageOf = ({ page, limit }: ListQuery) => ({
  skip: (page - 1) * limit,
  take: limit
});

export const pagination = (
  { page, limit }: ListQuery,
  total: number
) => ({ total, page, limit, totalPages: Math.ceil(total / limit) });

/** Case-insensitive "contains", or nothing when there is no search text. */
export const contains = (search?: string) =>
  search
    ? ({ contains: search, mode: "insensitive" } as const)
    : undefined;
