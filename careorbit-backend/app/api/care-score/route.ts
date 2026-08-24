import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { computeCareScore } from "@/lib/care-score";

export async function GET() {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const result = await computeCareScore(auth.id);
  return NextResponse.json(result);
}
