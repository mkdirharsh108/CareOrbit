import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function GET() {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const steps = await prisma.carePlanStep.findMany({
    where: { userId: auth.id },
    orderBy: { order: "asc" },
  });
  return NextResponse.json({ steps });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const body = await req.json().catch(() => null);
  const { title, date, status } = body ?? {};
  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const last = await prisma.carePlanStep.findFirst({
    where: { userId: auth.id },
    orderBy: { order: "desc" },
  });

  const step = await prisma.carePlanStep.create({
    data: {
      userId: auth.id,
      title,
      date: date ? new Date(date) : null,
      status: status ?? "pending",
      order: (last?.order ?? 0) + 1,
    },
  });
  return NextResponse.json({ step }, { status: 201 });
}
