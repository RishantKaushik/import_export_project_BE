import { AppError } from "../utils/app-error";
import { prisma } from "../config/database";
import { hashPassword } from "../utils/password";
import { UserRole } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { usernameSchema } from "../validators/user.validator";

interface CreateUserInput {
  name: string;
  username: string;
  password: string;

  role?: UserRole;

  retailerGstNo?: string | null;
  retailerShopName?: string | null;
  retailerLogoSlogan?: string | null;
  retailerOfficeAddress?: string | null;
  retailerMobileNo?: string | null;
  alternateNo?: string | null;
  retailerEmail?: string | null;
  retailerLogoUrl?: string | null;
  retailerQuote?: string | null;
  retailerLegalTerm?: string | null;
}
interface UpdateUserInput {

  name?: string;
  username?: string;
  password?: string;

  retailerGstNo?: string | null;
  retailerShopName?: string | null;
  retailerLogoSlogan?: string | null;
  retailerOfficeAddress?: string | null;
  retailerMobileNo?: string | null;
  alternateNo?: string | null;
  retailerEmail?: string | null;
  retailerLogoUrl?: string | null;
  retailerQuote?: string | null;
  retailerLegalTerm?: string | null;
}

export const createUser = async (
  data: CreateUserInput
) => {
  const existingUser = await prisma.user.findUnique({
    where: {
      username: data.username
    }
  });

  if (existingUser) {
    throw new AppError(
      409,
      "Username already exists"
    );
  }

  const passwordHash = await hashPassword(data.password);

  return prisma.user.create({
    data: {
      name: data.name,
      username: data.username,
      retailerGstNo:
  data.retailerGstNo ?? null,

retailerShopName:
  data.retailerShopName ?? null,

retailerLogoSlogan:
  data.retailerLogoSlogan ?? null,

retailerOfficeAddress:
  data.retailerOfficeAddress ?? null,

retailerMobileNo:
  data.retailerMobileNo ?? null,

alternateNo:
  data.alternateNo ?? null,

retailerEmail:
  data.retailerEmail ?? null,

retailerLogoUrl:
  data.retailerLogoUrl ?? null,

retailerQuote:
  data.retailerQuote ?? null,

retailerLegalTerm:
  data.retailerLegalTerm ?? null,
      passwordHash,
      role: UserRole.RETAILER,
      isActive: true
    },

    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true
    }
  });
};

export const getUsers = async () => {
  return prisma.user.findMany({
    orderBy: {
      createdAt: "desc"
    },

    select: {
    id: true,
    name: true,
    username: true,
    role: true,
    isActive: true,

    retailerGstNo: true,
    retailerShopName: true,
    retailerLogoSlogan: true,
    retailerOfficeAddress: true,
    retailerMobileNo: true,
    alternateNo: true,
    retailerEmail: true,
    retailerLogoUrl: true,
    retailerQuote: true,
    retailerLegalTerm: true,

    createdAt: true,
    updatedAt: true
  }
  });
};

export const getUserById = async (
  id: number
) => {
  return prisma.user.findUnique({
  where: {
    id: id
  },
  select: {
    id: true,
    name: true,
    username: true,
    role: true,
    isActive: true,

    retailerGstNo: true,
    retailerShopName: true,
    retailerLogoSlogan: true,
    retailerOfficeAddress: true,
    retailerMobileNo: true,
    alternateNo: true,
    retailerEmail: true,
    retailerLogoUrl: true,
    retailerQuote: true,
    retailerLegalTerm: true,

    createdAt: true,
    updatedAt: true
  }
})
};

export const updateUser = async (
  id: number,
  data: UpdateUserInput
) => {
  const user = await prisma.user.findUnique({
    where: { id }
  });

  if (!user) {
    throw new AppError(
      404,
      "User not found"
    );
  }

  if (
    data.username &&
    data.username !== user.username
  ) {
    usernameSchema.parse(data.username);

    const existingUser =
      await prisma.user.findUnique({
        where: {
          username: data.username
        }
      });

    if (existingUser) {
      throw new AppError(
      409,
      "Username already exists"
    );
    }
  }

  const { password, ...details } = data;
  const updateData: Prisma.UserUpdateInput = { ...details };

  if (password !== undefined) {
    updateData.passwordHash = await hashPassword(password);
  }

  return prisma.user.update({
    where: {
      id
    },

    data: updateData,

    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true
    }
  });
};

export const updateUserStatus = async (
  id: number,
  isActive: boolean,
  currentUserId: number
) => {
  if (id === currentUserId && !isActive) {
    throw new AppError(
      400,
      "You cannot deactivate your own account"
    );
  }

  const user = await prisma.user.findUnique({
    where: { id }
  });

  if (!user) {
    throw new AppError(
      404,
      "User not found"
    );
  }

  return prisma.user.update({
    where: {
      id
    },

    data: {
      isActive
    },

    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      isActive: true,
      updatedAt: true
    }
  });
};