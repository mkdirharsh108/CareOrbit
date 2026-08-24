import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./db";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./auth";

/**
 * Reads the session cookie (App Router server context), verifies it, and
 * returns the logged-in user — or null if there isn't one / it's invalid.
 */
export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const userId = await verifySessionToken(token);
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, initials: true, createdAt: true },
  });
  return user;
}

/**
 * Use at the top of any protected route handler:
 *
 *   const auth = await requireUser();
 *   if (auth instanceof NextResponse) return auth; // 401 already sent
 *   const user = auth;
 */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  return user;
}
