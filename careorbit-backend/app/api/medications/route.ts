import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

function startOfDay(d: Date) {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

// GET /api/medications?date=2024-10-14 — list active meds plus whether
// today's (or the given date's) dose has been logged as taken.
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const dateParam = req.nextUrl.searchParams.get("date");
  const day = startOfDay(dateParam ? new Date(dateParam) : new Date());

  const medications = await prisma.medication.findMany({
    where: { userId: auth.id, active: true },
    include: { logs: { where: { date: day } } },
    orderBy: { createdAt: "asc" },
  });

  const withStatus = medications.map((m) => ({
    id: m.id,
    name: m.name,
    dose: m.dose,
    schedule: m.schedule,
    timeLabel: m.timeLabel,
    taken: m.logs[0]?.taken ?? false,
    takenAt: m.logs[0]?.takenAt ?? null,
  }));

  return NextResponse.json({ medications: withStatus, date: day });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const body = await req.json().catch(() => null);
  const { name, dose, schedule, timeLabel } = body ?? {};
  if (!name || !dose || !schedule) {
    return NextResponse.json({ error: "name, dose and schedule are required" }, { status: 400 });
  }

  const medication = await prisma.medication.create({
    data: { userId: auth.id, name, dose, schedule, timeLabel },
  });
  return NextResponse.json({ medication }, { status: 201 });
}
