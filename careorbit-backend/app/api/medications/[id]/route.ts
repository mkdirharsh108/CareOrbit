import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

async function loadOwned(id: string, userId: string) {
  const medication = await prisma.medication.findUnique({ where: { id } });
  if (!medication || medication.userId !== userId) return null;
  return medication;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const existing = await loadOwned(id, auth.id);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const { name, dose, schedule, timeLabel, active } = body;

  const medication = await prisma.medication.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(dose !== undefined && { dose }),
      ...(schedule !== undefined && { schedule }),
      ...(timeLabel !== undefined && { timeLabel }),
      ...(active !== undefined && { active }),
    },
  });
  return NextResponse.json({ medication });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const existing = await loadOwned(id, auth.id);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Deactivate rather than delete so historical logs (and the care score) stay intact.
  const medication = await prisma.medication.update({ where: { id }, data: { active: false } });
  return NextResponse.json({ medication });
}
