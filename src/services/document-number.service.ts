import type { Prisma } from "@prisma/client";

/**
 * Takes the next number of a series, starting at 1.
 *
 * It is part of the caller's transaction: if saving fails, the number is
 * given back, so a series has no gaps.
 */
export const nextNumber = async (
  tx: Prisma.TransactionClient,
  retailerId: number,
  series: string
): Promise<string> => {
  const { lastNumber } = await tx.documentCounter.upsert({
    where: { retailerId_series: { retailerId, series } },
    create: { retailerId, series, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } }
  });

  return `${series}/${String(lastNumber).padStart(5, "0")}`;
};
