import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

async function loadOwned(id: string, userId: string) {
  const appointment = await prisma.appointment.findUnique({ where: { id } });
  if (!appointment || appointment.userId !== userId) return null;
  return appointment;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const appointment = await loadOwned(id, auth.id);
  if (!appointment) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ appointment });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const existing = await loadOwned(id, auth.id);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const { title, providerName, providerSpecialty, date, startTime, endTime, type, location, status } = body;

  const appointment = await prisma.appointment.update({
    where: { id },
    data: {
      ...(title !== undefined && { title }),
      ...(providerName !== undefined && { providerName }),
      ...(providerSpecialty !== undefined && { providerSpecialty }),
      ...(date !== undefined && { date: new Date(date) }),
      ...(startTime !== undefined && { startTime }),
      ...(endTime !== undefined && { endTime }),
      ...(type !== undefined && { type }),
      ...(location !== undefined && { location }),
      ...(status !== undefined && { status }),
    },
  });
  return NextResponse.json({ appointment });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const existing = await loadOwned(id, auth.id);
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Soft-cancel rather than hard delete, so history / care score stay intact.
  const appointment = await prisma.appointment.update({ where: { id }, data: { status: "cancelled" } });
  return NextResponse.json({ appointment });
}
