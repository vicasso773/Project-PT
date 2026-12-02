import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadCompetitors, loadReport, loadScanRow, scanStatus } from "@/lib/db";
import { ScanProgress } from "@/components/ScanProgress";
import { baseUrl, parseLang, qrSvg, reportPath } from "@/lib/share";
import { ReportView } from "@/components/report/ReportView";
import { airtableEnabled } from "@/lib/airtable";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const row = await loadReport((await params).id);
  if (!row) return { title: "Scanning… | Precise Talons", robots: { index: false } };
  return {
    title: `${row.businessName}: ${row.score ?? "—"}/100 | Precise Talons`,
    description: `Website report for ${row.businessName}, by Precise Talons.`,
    robots: { index: false }, // reports are private-by-link
  };
}

export default async function ReportPage({ params, searchParams }: Props) {
  const { id } = await params;
  const lang = parseLang((await searchParams).lang);
  const row = await loadReport(id);
  if (!row) {
    // Still scanning (or failed)? Show progress instead of "not found".
    const pending = await loadScanRow(id);
    if (!pending) notFound();
    const s = await scanStatus(id);
    return <ScanProgress id={id} url={pending.url} startedAt={pending.createdAt.toISOString()} initialError={s?.status === "error" ? (s.error ?? "The scan failed.") : null} />;
  }
  const shareUrl = (await baseUrl()) + reportPath(id, lang);
  return <ReportView report={row.data} id={row.id} lang={lang} shareUrl={shareUrl} qr={await qrSvg(shareUrl)} competitors={await loadCompetitors(row.data)} lead={airtableEnabled() ? { savedAt: row.leadSavedAt?.toISOString() ?? null } : null} />;
}
