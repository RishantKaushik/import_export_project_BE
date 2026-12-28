import { AppError } from "../utils/app-error";
import { prisma } from "../config/database";

interface CreateRateInput {
  productId: number;
  ratePerKg: number;
}

export const createRate = async (
  data: CreateRateInput
) => {
  return prisma.$transaction(async (tx) => {
    // Price changes of one product run one after the other, so that only one
    // rate can end up active.
    await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${data.productId} FOR UPDATE`;

    const product =
      await tx.product.findUnique({
        where: {
          id: data.productId
        }
      });

    if (!product) {
      throw new AppError(
        404,
        "Product not found"
      );
    }

    if (!product.isActive) {
      throw new AppError(
        400,
        "Cannot create rate for inactive product"
      );
    }

    // Deactivate the currently active rate.
    await tx.rate.updateMany({
      where: {
        productId: data.productId,
        isActive: true
      },

      data: {
        isActive: false,
        effectiveTo: new Date()
      }
    });

    return tx.rate.create({
      data: {
        productId: data.productId,
        ratePerKg: data.ratePerKg,
        effectiveFrom: new Date(),
        isActive: true
      },

      include: {
        product: {
          select: {
            id: true,
            name: true,
            code: true
          }
        }
      }
    });
  });
};

export const getRates = async (
  productId?: number
) => {
  return prisma.rate.findMany({
    where: productId
      ? {
          productId
        }
      : undefined,

    orderBy: {
      effectiveFrom: "desc"
    },

    include: {
      product: {
        select: {
          id: true,
          name: true,
          code: true
        }
      }
    }
  });
};

export const getActiveRate = async (
  productId: number
) => {
  return prisma.rate.findFirst({
    where: {
      productId,
      isActive: true
    },

    orderBy: {
      effectiveFrom: "desc"
    }
  });
};