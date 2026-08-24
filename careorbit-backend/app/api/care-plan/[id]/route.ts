import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const existing = await prisma.carePlanStep.findUnique({ where: { id } });
  if (!existing || existing.userId !== auth.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const { title, status, date, order } = body;

  const step = await prisma.carePlanStep.update({
    where: { id },
    data: {
      ...(title !== undefined && { title }),
      ...(status !== undefined && { status }),
      ...(date !== undefined && { date: date ? new Date(date) : null }),
      ...(order !== undefined && { order }),
    },
  });
  return NextResponse.json({ step });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const existing = await prisma.carePlanStep.findUnique({ where: { id } });
  if (!existing || existing.userId !== auth.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.carePlanStep.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
