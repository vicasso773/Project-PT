// GET /api/status/<id>  →  { status: "pending" | "done" | "error", error? }
// Polled by the report page while a scan runs. Reveals nothing but the status.

import { NextResponse } from "next/server";
import { scanStatus } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await scanStatus((await params).id).catch(() => null);
  if (!s) return NextResponse.json({ status: "missing" }, { status: 404 });
  return NextResponse.json(s, { headers: { "Cache-Control": "no-store" } });
}
