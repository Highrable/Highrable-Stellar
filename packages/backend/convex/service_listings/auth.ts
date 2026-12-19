import { ForbiddenError } from "../_shared/errors";
import { verifyToken } from "../newsfeed/auth";

export async function requireVerifiedWallet(sessionToken: string | undefined): Promise<string> {
  if (!sessionToken?.trim()) {
    throw new ForbiddenError("A valid Highrable session is required.");
  }
  try {
    return await verifyToken(sessionToken);
  } catch {
    throw new ForbiddenError("A valid Highrable session is required.");
  }
}
