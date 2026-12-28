import { AppError } from "../utils/app-error";
import { prisma } from "../config/database";

interface CreateRateInput {
  productId: number;
  ratePerKg: number;
}

export const createRate = async (
  data: CreateRateInput
) => {
  const product =
    await prisma.product.findUnique({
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
  await prisma.rate.updateMany({
    where: {
      productId: data.productId,
      isActive: true
    },

    data: {
      isActive: false,
      effectiveTo: new Date()
    }
  });

  return prisma.rate.create({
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