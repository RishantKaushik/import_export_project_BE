import type { Request, Response } from "express";
import { profileService } from "../services/profile.service";

export const getProfile = async (
  req: Request,
  res: Response
) => {
  try {
    const userId = req.user.id;

    const profile = await profileService.getProfile(userId);

    return res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error: unknown) {
    console.error("GET PROFILE ERROR:", error);

    if (error instanceof Error && error.message === "USER_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to fetch profile.",
    });
  }
};