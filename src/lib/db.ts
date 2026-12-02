import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { randomBytes } from "node:crypto";
import type { ScanReport } from "./scanner/types";

// One shared database connection (Next.js reloads code in development).
// Locally: the SQLite file in DATABASE_URL. On Vercel: Turso (hosted SQLite) when TURSO_DATABASE_URL is set.
function makeClient() {
  if (process.env.TURSO_DATABASE_URL) {
    const adapter = new PrismaLibSQL({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
    return new PrismaClient({ adapter });
  }
  return new PrismaClient();
}
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? makeClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;

/** Short, unguessable id for share links, e.g. "k3x9q2mwp7". */
export function newId(): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(10);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return url.toLowerCase();
  }
};

export async function saveReport(report: ScanReport, opts: { kind?: "site" | "places"; parentId?: string } = {}) {
  const id = newId();
  await prisma.scan.create({
    data: {
      id,
      url: report.finalUrl,
      host: opts.kind === "places" ? `places:${report.businessName.toLowerCase()}` : hostOf(report.finalUrl),
      businessName: report.businessName,
      score: report.score,
      label: report.label,
      kind: opts.kind ?? "site",
      parentId: opts.parentId ?? null,
      report: JSON.stringify(report),
    },
  });
  return id;
}

/** A finished report (null if it doesn't exist, or is still scanning / failed). */
export async function loadReport(id: string) {
  const row = await prisma.scan.findUnique({ where: { id } });
  if (!row || row.status !== "done") return null;
  return { ...row, data: JSON.parse(row.report) as ScanReport };
}

/** Any scan row, finished or not. */
export async function loadScanRow(id: string) {
  return prisma.scan.findUnique({ where: { id }, select: { id: true, status: true, error: true, url: true, createdAt: true } });
}

/**
 * A scan of the same site we can reuse: a finished one from the last hour (the 1-hour cache),
 * or one that's still running from the last 5 minutes (so a double-tap doesn't start two scans).
 */
export async function recentScan(host: string, includeRunning = true) {
  const now = Date.now();
  return prisma.scan.findFirst({
    where: {
      host,
      kind: "site",
      OR: [
        { status: "done", createdAt: { gte: new Date(now - 60 * 60 * 1000) } },
        ...(includeRunning ? [{ status: "pending", createdAt: { gte: new Date(now - 5 * 60 * 1000) } }] : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
}

/** Create a placeholder row for a scan that's about to run in the background. */
export async function createPendingScan(url: string) {
  const id = newId();
  const host = hostOf(url);
  await prisma.scan.create({ data: { id, url, host, businessName: host, report: "{}", status: "pending" } });
  return id;
}

/** Fill in a finished background scan. */
export async function finishScan(id: string, report: ScanReport) {
  await prisma.scan.update({
    where: { id },
    data: { status: "done", url: report.finalUrl, businessName: report.businessName, score: report.score, label: report.label, report: JSON.stringify(report) },
  });
}

/** Mark a background scan as failed, with a plain-English reason. */
export async function failScan(id: string, error: string) {
  await prisma.scan.update({ where: { id }, data: { status: "error", error: error.slice(0, 500) } });
}

/** Status of a scan, for the report page to poll. Scans stuck "pending" over 6 minutes count as failed. */
export async function scanStatus(id: string) {
  const row = await prisma.scan.findUnique({ where: { id }, select: { status: true, error: true, createdAt: true } });
  if (!row) return null;
  if (row.status === "pending" && Date.now() - row.createdAt.getTime() > 6 * 60 * 1000)
    return { status: "error", error: "The scan didn't finish in time. Please try again." };
  return { status: row.status, error: row.error };
}

/** Load the competitor reports attached to a report. */
export async function loadCompetitors(report: ScanReport) {
  return Promise.all(
    (report.compare ?? []).map(async (c) => ({
      input: c.input,
      id: c.id,
      error: c.error,
      report: c.id ? ((await loadReport(c.id))?.data ?? null) : null,
    })),
  );
}

/** Turn a database failure into a plain-English explanation (shown in the app). */
export function databaseProblem(e: unknown): string | null {
  const msg = `${(e as Error)?.name ?? ""} ${(e as Error)?.message ?? ""}`;
  if (!/prisma|sqlite|libsql|database|no such table|SQLITE|LibsqlError|turso/i.test(msg)) return null;
  if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL)
    return "The database isn't connected: TURSO_DATABASE_URL isn't set in Vercel. Add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN under Settings → Environment Variables, then redeploy.";
  if (/no such table/i.test(msg))
    return "The database is connected but its tables haven't been created yet. Run the Turso setup step (npm run db:turso) from the README.";
  if (/401|unauthori[sz]ed|token/i.test(msg))
    return "The database rejected the login. Check TURSO_AUTH_TOKEN in Vercel, then redeploy.";
  return `The database had a problem: ${msg.trim().slice(0, 200)}`;
}
