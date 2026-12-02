"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const STEPS = [
  "Opening the website…",
  "Reading the page like a customer would…",
  "Checking phone, buttons and forms…",
  "Checking Google basics…",
  "Testing links…",
  "Running Google's mobile speed test (this is the slow part)…",
  "Adding it all up…",
];

/**
 * Shown on the report page while a scan is still running on the server.
 * Checks back every few seconds (and right away when you return to the app), then shows the report.
 * Locking the phone or losing signal doesn't stop the scan.
 */
export function ScanProgress({ id, url, startedAt, initialError }: { id: string; url: string; startedAt: string; initialError: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError);
  const [now, setNow] = useState(() => Date.now());
  const elapsed = Math.max(0, Math.round((now - new Date(startedAt).getTime()) / 1000));
  const step = Math.min(STEPS.length - 1, Math.floor(elapsed / 8));

  const check = useCallback(async () => {
    try {
      const res = await fetch(`/api/status/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (json.status === "done") router.refresh();
      else if (json.status === "error") setError(json.error ?? "The scan failed. Please try again.");
    } catch {
      /* no signal right now: just try again on the next tick */
    }
  }, [id, router]);

  useEffect(() => {
    if (error) return;
    const poll = setInterval(check, 3000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", check);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", check);
    };
  }, [check, error]);

  const host = url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-12">
      <Link href="/" className="text-sm font-semibold tracking-[0.25em] text-sage-light">PRECISE TALONS</Link>
      <h1 className="mt-3 break-all font-serif text-4xl leading-tight">{host}</h1>
      {error ? (
        <>
          <div className="mt-6 rounded-2xl border border-score-red/40 bg-score-red/10 p-4" role="alert">{error}</div>
          <Link href="/" className="mt-4 self-start rounded-2xl bg-sage px-5 py-3 font-semibold text-charcoal">Try another scan</Link>
        </>
      ) : (
        <div className="mt-6 rounded-2xl border border-line bg-panel p-5" aria-live="polite">
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-sage transition-[width] duration-1000" style={{ width: `${Math.min(95, ((step + 1) / STEPS.length) * 100)}%` }} />
          </div>
          <p className="mt-3 text-lg">{STEPS[step]}</p>
          <p className="mt-2 text-sm text-muted">
            {elapsed}s · Usually 20–90 seconds. You can lock your phone or switch apps; the report will be here when you come back.
          </p>
        </div>
      )}
    </main>
  );
}
