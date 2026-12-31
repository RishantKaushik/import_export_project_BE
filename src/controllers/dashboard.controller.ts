import type { Request, Response } from "express";

import { getDashboard } from "../services/dashboard.service";

export const getDashboardSummary = async (req: Request, res: Response) => {
  res.json({ success: true, data: await getDashboard(req.user) });
};
