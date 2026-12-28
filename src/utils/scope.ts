import type { UserRole } from "@prisma/client";

export interface Viewer {
  id: number;
  role: UserRole;
}

/** Admins see every record, retailers only their own. */
export const visibleTo = (viewer: Viewer): { retailerId?: number } =>
  viewer.role === "ADMIN" ? {} : { retailerId: viewer.id };
