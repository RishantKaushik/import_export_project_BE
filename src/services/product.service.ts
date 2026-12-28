import { randomUUID } from "node:crypto";

import { AppError } from "../utils/app-error";
import { prisma } from "../config/database";

interface CreateProductInput {
  name: string;
  ratePerKg: number;
}

interface UpdateProductInput {
  name?: string;
  code?: string;
}


// ==================================================
// CREATE PRODUCT
// ==================================================

export const createProduct = async (
  data: CreateProductInput
) => {

  return prisma.$transaction(async (tx) => {

    const product =
      await tx.product.create({
        data: {
          name: data.name,
          // Placeholder until the id is known. It has to be unique,
          // because two products can be created at the same time.
          code: `TEMP-${randomUUID()}`,
          isActive: true
        }
      });

    const code =
      `PRD-${String(product.id).padStart(6, "0")}`;

    const updatedProduct =
      await tx.product.update({
        where: {
          id: product.id
        },

        data: {
          code
        }
      });

    const rate =
      await tx.rate.create({
        data: {
          productId: product.id,
          ratePerKg: data.ratePerKg,
          effectiveFrom: new Date(),
          isActive: true
        }
      });

    return {
      ...updatedProduct,
      rate
    };

  });

};


// ==================================================
// GET ALL PRODUCTS
// ==================================================

export const getProducts = async () => {

  const products =
    await prisma.product.findMany({

      orderBy: {
        createdAt: "desc"
      },

      include: {

        rates: {
          where: {
            isActive: true
          },

          orderBy: {
            effectiveFrom: "desc"
          },

          take: 1
        }

      }

    });


  return products.map(
    (product) => ({

      id: product.id,

      name: product.name,

      code: product.code,

      isActive:
        product.isActive,

      ratePerKg:
        product.rates.length > 0
          ? product.rates[0]
              .ratePerKg
              .toString()
          : null,

      createdAt:
        product.createdAt,

      updatedAt:
        product.updatedAt

    })
  );

};


// ==================================================
// GET PRODUCT BY ID
// ==================================================

export const getProductById = async (
  id: number
) => {

  const product =
    await prisma.product.findUnique({

      where: {
        id
      },

      include: {

        rates: {
          where: {
            isActive: true
          },

          orderBy: {
            effectiveFrom: "desc"
          },

          take: 1
        }

      }

    });


  if (!product) {
    return null;
  }


  return {

    id: product.id,

    name: product.name,

    code: product.code,

    isActive:
      product.isActive,

    ratePerKg:
      product.rates.length > 0
        ? product.rates[0]
            .ratePerKg
            .toString()
        : null,

    createdAt:
      product.createdAt,

    updatedAt:
      product.updatedAt

  };

};


// ==================================================
// UPDATE PRODUCT
// ==================================================

export const updateProduct = async (
  id: number,
  data: UpdateProductInput
) => {

  const product =
    await prisma.product.findUnique({
      where: {
        id
      }
    });


  if (!product) {

    throw new AppError(
      404,
      "Product not found"
    );

  }


  if (
    data.code &&
    data.code !== product.code
  ) {

    const existing =
      await prisma.product.findUnique({

        where: {
          code: data.code
        }

      });


    if (existing) {

      throw new AppError(
      409,
      "Product code already exists"
    );

    }

  }


  return prisma.product.update({

    where: {
      id
    },

    data

  });

};


// ==================================================
// UPDATE PRODUCT STATUS
// ==================================================

export const updateProductStatus = async (
  id: number,
  isActive: boolean
) => {

  const product =
    await prisma.product.findUnique({

      where: {
        id
      }

    });


  if (!product) {

    throw new AppError(
      404,
      "Product not found"
    );

  }


  return prisma.product.update({

    where: {
      id
    },

    data: {
      isActive
    }

  });

};