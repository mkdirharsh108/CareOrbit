import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth";

const prisma = new PrismaClient();

function daysFromNow(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(0, 0, 0, 0);
  return d;
}

async function main() {
  const passwordHash = await hashPassword("password123");

  const jordan = await prisma.user.upsert({
    where: { email: "jordan@careorbit.dev" },
    update: {},
    create: {
      name: "Jordan Davis",
      email: "jordan@careorbit.dev",
      passwordHash,
      initials: "JD",
    },
  });

  await prisma.appointment.create({
    data: {
      userId: jordan.id,
      title: "Annual wellness visit",
      providerName: "Dr. Maya Chen",
      providerSpecialty: "Primary Care",
      date: daysFromNow(9),
      startTime: "10:30 AM",
      endTime: "11:15 AM",
      type: "video",
      status: "confirmed",
    },
  });

  const meds = [
    { name: "Lisinopril", dose: "10mg", schedule: "morning", timeLabel: "Morning" },
    { name: "Vitamin D", dose: "2000 IU", schedule: "afternoon", timeLabel: "With lunch" },
    { name: "Metformin", dose: "500mg", schedule: "evening", timeLabel: "Evening" },
  ];

  for (const m of meds) {
    const med = await prisma.medication.create({ data: { userId: jordan.id, ...m } });
    if (m.name === "Metformin") {
      await prisma.medicationLog.create({
        data: { medicationId: med.id, date: daysFromNow(0), taken: true, takenAt: new Date() },
      });
    }
  }

  const steps = [
    { title: "Initial consultation", status: "completed", order: 1, date: new Date("2024-09-12") },
    { title: "Lab work & results", status: "completed", order: 2, date: new Date("2024-09-19") },
    { title: "Wellness visit", status: "up_next", order: 3, date: daysFromNow(9) },
    { title: "Personalized care plan", status: "pending", order: 4, date: daysFromNow(18) },
  ];
  for (const s of steps) {
    await prisma.carePlanStep.create({ data: { userId: jordan.id, ...s } });
  }

  await prisma.visitSummary.create({
    data: {
      userId: jordan.id,
      summary:
        "Blood pressure and weight were stable since the last visit. Discussed continuing current medications.",
      flaggedItem: "Lisinopril refill runs out in 5 days — worth requesting a renewal.",
    },
  });

  const providers = [
    { name: "Dr. Maya Chen", specialty: "Primary Care", rating: 4.9, location: "Downtown Clinic" },
    { name: "Dr. Ravi Anand", specialty: "Cardiology", rating: 4.8, location: "Heart Health Center" },
    { name: "Dr. Sarah Lin", specialty: "Dermatology", rating: 4.7, location: "Skin & Wellness" },
    { name: "Dr. Owen Brooks", specialty: "Endocrinology", rating: 4.6, location: "Metro Medical" },
  ];
  for (const p of providers) {
    await prisma.provider.create({ data: p });
  }

  console.log("Seeded database. Demo login: jordan@careorbit.dev / password123");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
