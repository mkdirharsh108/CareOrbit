import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { computeCareScore } from "@/lib/care-score";

function startOfDay(d: Date) {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

// GET /api/dashboard
// One-shot payload for the homepage: next appointment, care score,
// today's medications, care plan progress, and Medi's latest insight.
export async function GET() {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const today = startOfDay(new Date());

  const [nextAppointment, careScore, medications, carePlanSteps, latestSummary] = await Promise.all([
    prisma.appointment.findFirst({
      where: { userId: auth.id, date: { gte: new Date() }, status: { not: "cancelled" } },
      orderBy: { date: "asc" },
    }),
    computeCareScore(auth.id),
    prisma.medication.findMany({
      where: { userId: auth.id, active: true },
      include: { logs: { where: { date: today } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.carePlanStep.findMany({ where: { userId: auth.id }, orderBy: { order: "asc" } }),
    prisma.visitSummary.findFirst({ where: { userId: auth.id }, orderBy: { createdAt: "desc" } }),
  ]);

  const todaysMedications = medications.map((m) => ({
    id: m.id,
    name: m.name,
    dose: m.dose,
    timeLabel: m.timeLabel,
    taken: m.logs[0]?.taken ?? false,
  }));

  return NextResponse.json({
    user: auth,
    nextAppointment,
    careScore,
    medications: {
      takenCount: todaysMedications.filter((m) => m.taken).length,
      totalCount: todaysMedications.length,
      items: todaysMedications,
    },
    carePlan: carePlanSteps,
    companion: {
      summary: latestSummary?.summary ?? null,
      flaggedItem: latestSummary?.flaggedItem ?? null,
    },
  });
}
