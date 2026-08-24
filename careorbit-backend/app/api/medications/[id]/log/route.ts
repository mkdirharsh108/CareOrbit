import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

function startOfDay(d: Date) {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

// POST /api/medications/:id/log  { date?: string, taken?: boolean }
// Marks a medication's dose taken (default true) for the given day
// (default today). Upserts so re-tapping "taken" toggles cleanly.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const medication = await prisma.medication.findUnique({ where: { id } });
  if (!medication || medication.userId !== auth.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const day = startOfDay(body.date ? new Date(body.date) : new Date());
  const taken = body.taken ?? true;

  const log = await prisma.medicationLog.upsert({
    where: { medicationId_date: { medicationId: id, date: day } },
    update: { taken, takenAt: taken ? new Date() : null },
    create: { medicationId: id, date: day, taken, takenAt: taken ? new Date() : null },
  });

  return NextResponse.json({ log });
}
