import { prisma } from "../config/database";
import { hashPassword } from "../utils/password";
import { UserRole } from "@prisma/client";
import { Prisma } from "@prisma/client";

interface CreateUserInput {
  name: string;
  username: string;
  password: string;

  role?: UserRole;

  retailerGstNo?: string;
  retailerShopName?: string;
  retailerLogoSlogan?: string;
  retailerOfficeAddress?: string;
  retailerMobileNo?: string;
  alternateNo?: string;
  retailerEmail?: string;
  retailerLogoUrl?: string;
  retailerQuote?: string;
  retailerLegalTerm?: string;
}
interface UpdateUserInput {

  name?: string;
  username?: string;
  password?: string;

  retailerGstNo?: string;
  retailerShopName?: string;
  retailerLogoSlogan?: string;
  retailerOfficeAddress?: string;
  retailerMobileNo?: string;
  alternateNo?: string;
  retailerEmail?: string;
  retailerLogoUrl?: string;
  retailerQuote?: string;
  retailerLegalTerm?: string;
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
    throw new Error("Username already exists");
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
    throw new Error("User not found");
  }

  if (
    data.username &&
    data.username !== user.username
  ) {
    const existingUser =
      await prisma.user.findUnique({
        where: {
          username: data.username
        }
      });

    if (existingUser) {
      throw new Error("Username already exists");
    }
  }

  const updateData: Prisma.UserUpdateInput = {};

  if (data.name !== undefined) {
  updateData.name = data.name;
}

if (data.username !== undefined) {
  updateData.username = data.username;
}


if (data.retailerGstNo !== undefined) {
  updateData.retailerGstNo = data.retailerGstNo;
}

if (data.retailerShopName !== undefined) {
  updateData.retailerShopName = data.retailerShopName;
}

if (data.retailerLogoSlogan !== undefined) {
  updateData.retailerLogoSlogan =
    data.retailerLogoSlogan;
}

if (data.retailerOfficeAddress !== undefined) {
  updateData.retailerOfficeAddress =
    data.retailerOfficeAddress;
}

if (data.retailerMobileNo !== undefined) {
  updateData.retailerMobileNo =
    data.retailerMobileNo;
}

if (data.alternateNo !== undefined) {
  updateData.alternateNo =
    data.alternateNo;
}

if (data.retailerEmail !== undefined) {
  updateData.retailerEmail =
    data.retailerEmail;
}

if (data.retailerLogoUrl !== undefined) {
  updateData.retailerLogoUrl =
    data.retailerLogoUrl;
}

if (data.retailerQuote !== undefined) {
  updateData.retailerQuote =
    data.retailerQuote;
}

if (data.retailerLegalTerm !== undefined) {
  updateData.retailerLegalTerm =
    data.retailerLegalTerm;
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
  isActive: boolean
) => {
  const user = await prisma.user.findUnique({
    where: { id }
  });

  if (!user) {
    throw new Error("User not found");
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