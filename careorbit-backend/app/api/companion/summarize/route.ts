import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

// POST /api/companion/summarize  { appointmentId: string, notes: string }
//
// Turns raw visit notes into a short patient-facing summary + one flagged
// item. If ANTHROPIC_API_KEY is set, it calls Claude for real; otherwise
// it falls back to a simple extractive summary so the endpoint still works
// out of the box with zero external setup.
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (auth instanceof NextResponse) return auth;

  const body = await req.json().catch(() => null);
  const { appointmentId, notes } = body ?? {};
  if (!notes || typeof notes !== "string") {
    return NextResponse.json({ error: "notes (string) is required" }, { status: 400 });
  }

  const { summary, flaggedItem } = process.env.ANTHROPIC_API_KEY
    ? await summarizeWithClaude(notes)
    : summarizeLocally(notes);

  const visitSummary = await prisma.visitSummary.create({
    data: { userId: auth.id, appointmentId, summary, flaggedItem },
  });

  return NextResponse.json({ visitSummary }, { status: 201 });
}

function summarizeLocally(notes: string) {
  const sentences = notes
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const summary = sentences.slice(0, 2).join(" ") || notes.slice(0, 200);
  const flaggedItem =
    sentences.find((s) => /follow.?up|refill|worth|watch|monitor|schedule/i.test(s)) ?? null;
  return { summary, flaggedItem };
}

async function summarizeWithClaude(notes: string) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 300,
      system:
        "You summarize clinical visit notes for a patient-facing app called CareOrbit. " +
        'Respond ONLY with JSON: {"summary": string, "flaggedItem": string | null}. ' +
        "summary: 1-2 short, warm, plain-language sentences. flaggedItem: one concrete thing worth " +
        "the patient's attention (a refill, a follow-up, a number to watch), or null if nothing stands out.",
      messages: [{ role: "user", content: notes }],
    }),
  });

  if (!res.ok) {
    // Fail soft rather than breaking the request if the API call has an issue.
    return summarizeLocally(notes);
  }

  const data = await res.json();
  const text = data.content?.find((b: { type: string }) => b.type === "text")?.text ?? "{}";
  try {
    const parsed = JSON.parse(text);
    return { summary: parsed.summary ?? "", flaggedItem: parsed.flaggedItem ?? null };
  } catch {
    return summarizeLocally(notes);
  }
}
