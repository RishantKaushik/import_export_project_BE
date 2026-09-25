import { prisma } from "../config/database";

export const profileService = {
  async getProfile(userId: number) {
    const user = await prisma.user.findUnique({
      where: {
        id: userId,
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
        updatedAt: true,
      },
    });

    if (!user) {
      throw new Error("USER_NOT_FOUND");
    }

    return user;
  },
};