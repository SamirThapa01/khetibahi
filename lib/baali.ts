import { isValidObjectId } from "mongoose";
import { Baali } from "@/models/Baali";

/**
 * Checks the baali sent with a sale or expense. It must belong to this user
 * and be for the same crop. "" means General (no baali).
 * Returns null if it is not allowed.
 */
export async function checkBaaliId(userId: string, baaliId: unknown, crop: string): Promise<string | null> {
  if (!baaliId) return "";
  if (typeof baaliId !== "string" || !isValidObjectId(baaliId)) return null;
  const found = await Baali.exists({ _id: baaliId, userId, crop });
  return found ? baaliId : null;
}

/** MongoDB condition for the ?baali= filter: an id, or "none" for General */
export function baaliCondition(param: string | null) {
  if (!param || param === "All") return null;
  return param === "none" ? { $in: ["", null] } : param;
}
