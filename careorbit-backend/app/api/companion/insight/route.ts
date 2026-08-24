import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

// GET /api/companion/insight
// Returns "Medi"'s latest visit summary plus a freshly computed flagged
// item, derived from real data (missed doses, upcoming ref-fill-worthy
// patterns, an approaching appointment) rather than a canned string.
export async function GET() {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const [latestSummary, medications, nextAppointment] = await Promise.all([
    prisma.visitSummary.findFirst({ where: { userId: auth.id }, orderBy: { createdAt: "desc" } }),
    prisma.medication.findMany({
      where: { userId: auth.id, active: true },
      include: { logs: { where: { date: { gte: sevenDaysAgo() } } } },
    }),
    prisma.appointment.findFirst({
      where: { userId: auth.id, date: { gte: new Date() }, status: { not: "cancelled" } },
      orderBy: { date: "asc" },
    }),
  ]);

  let flaggedItem: string | null = latestSummary?.flaggedItem ?? null;

  const missedRecently = medications.find(
    (m) => m.logs.filter((l) => !l.taken).length >= 2
  );
  if (missedRecently) {
    flaggedItem = `You've missed a couple of doses of ${missedRecently.name} this week — worth setting a reminder.`;
  } else if (nextAppointment) {
    const daysAway = Math.ceil((nextAppointment.date.getTime() - Date.now()) / 86_400_000);
    if (daysAway <= 3) {
      flaggedItem = `Your ${nextAppointment.title.toLowerCase()} with ${nextAppointment.providerName} is in ${daysAway} day${daysAway === 1 ? "" : "s"} — add it to your calendar if you haven't.`;
    }
  }

  return NextResponse.json({
    summary: latestSummary?.summary ?? null,
    flaggedItem,
  });
}

function sevenDaysAgo() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  d.setHours(0, 0, 0, 0);
  return d;
}
