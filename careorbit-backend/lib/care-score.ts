import { prisma } from "./db";

/**
 * Computes a 0-100 "care score" from two signals:
 *  - Care plan progress: % of steps marked completed
 *  - Medication adherence: % of expected medication logs taken over the
 *    last 7 days (one expected log per active medication per day)
 *
 * Weighted 40/60 toward adherence, since it reflects daily behavior rather
 * than a mostly one-time checklist.
 */
export async function computeCareScore(userId: string) {
  const [steps, medications] = await Promise.all([
    prisma.carePlanStep.findMany({ where: { userId } }),
    prisma.medication.findMany({
      where: { userId, active: true },
      include: {
        logs: {
          where: { date: { gte: sevenDaysAgo() } },
        },
      },
    }),
  ]);

  const planProgress =
    steps.length === 0
      ? 1
      : steps.filter((s) => s.status === "completed").length / steps.length;

  let expectedLogs = 0;
  let takenLogs = 0;
  for (const med of medications) {
    for (let i = 0; i < 7; i++) {
      expectedLogs += 1;
    }
    takenLogs += med.logs.filter((l) => l.taken).length;
  }
  const adherence = expectedLogs === 0 ? 1 : takenLogs / expectedLogs;

  const score = Math.round((planProgress * 0.4 + adherence * 0.6) * 100);

  let label = "Getting started";
  if (score >= 90) label = "Excellent";
  else if (score >= 75) label = "Looking good";
  else if (score >= 50) label = "On track";
  else if (score >= 25) label = "Needs attention";

  return { score, label, planProgress, adherence };
}

function sevenDaysAgo() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  d.setHours(0, 0, 0, 0);
  return d;
}
