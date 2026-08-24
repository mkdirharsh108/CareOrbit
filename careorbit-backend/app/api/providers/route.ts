import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/providers?specialty=Cardiology&q=chen
export async function GET(req: NextRequest) {
  const specialty = req.nextUrl.searchParams.get("specialty");
  const q = req.nextUrl.searchParams.get("q");

  const providers = await prisma.provider.findMany({
    where: {
      ...(specialty ? { specialty: { equals: specialty } } : {}),
      ...(q ? { name: { contains: q } } : {}),
    },
    orderBy: { rating: "desc" },
  });
  return NextResponse.json({ providers });
}
