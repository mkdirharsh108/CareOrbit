import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const upcoming = req.nextUrl.searchParams.get("upcoming") === "true";
  const appointments = await prisma.appointment.findMany({
    where: {
      userId: auth.id,
      ...(upcoming ? { date: { gte: new Date() }, status: { not: "cancelled" } } : {}),
    },
    orderBy: { date: "asc" },
  });
  return NextResponse.json({ appointments });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const body = await req.json().catch(() => null);
  const { title, providerName, providerSpecialty, date, startTime, endTime, type, location } = body ?? {};

  if (!title || !providerName || !date || !startTime || !endTime) {
    return NextResponse.json(
      { error: "title, providerName, date, startTime and endTime are required" },
      { status: 400 }
    );
  }

  const appointment = await prisma.appointment.create({
    data: {
      userId: auth.id,
      title,
      providerName,
      providerSpecialty,
      date: new Date(date),
      startTime,
      endTime,
      type: type ?? "video",
      location,
      status: "confirmed",
    },
  });
  return NextResponse.json({ appointment }, { status: 201 });
}
