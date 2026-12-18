import Link from "next/link";
import { after } from "next/server";
import type { ReactNode } from "react";
import { formatRelative } from "@/lib/format";
import { isRunning, isStale, syncBlotato, type Brand, type SyncState } from "@/lib/social";
import { AutoRefresh, RefreshButton } from "@/components/social/refresh";
import { Alert, pillClass, pillTrack } from "@/components/ui/primitives";

export function Pill({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={pillClass(active)}>
      {children}
    </Link>
  );
}

/**
 * The top of the pages that show JodyOS's copy of Blotato: a pill per brand,
 * how old the copy is and Refresh. Older than 10 minutes, it refreshes after
 * the page is sent, and the page reloads itself when that's done. Pages using
 * it need `maxDuration`: a refresh can take a minute.
 */
export function BrandBar({ path, brands, current, state, now, children }: { path: string; brands: Brand[]; current: Brand | null; state: SyncState; now: Date; children?: ReactNode }) {
  const running = isRunning(state, now);
  const stale = isStale(state, now);
  if (stale && !running) after(() => syncBlotato().then(() => undefined));
  const working = running || stale;

  return (
    <>
      <AutoRefresh active={working} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Brands" className={pillTrack}>
          {brands.map((b) => (
            <Pill key={b.business.id} href={`${path}?b=${b.business.slug}`} active={b.business.id === current?.business.id}>
              {b.business.name}
            </Pill>
          ))}
          {children}
        </nav>
        <span className="flex flex-wrap items-center gap-3 text-sm text-muted">
          {state.lastSyncAt ? <span>Updated {formatRelative(new Date(state.lastSyncAt), now)}</span> : null}
          <RefreshButton busy={working} />
        </span>
      </div>
      {state.lastError ? <Alert>The last refresh from Blotato didn&apos;t work: {state.lastError}</Alert> : null}
    </>
  );
}

export function ConnectBlotato() {
  return (
    <div className="animate-rise rounded-3xl bg-wash p-6 sm:p-8">
      <p className="text-2xl font-extrabold">Connect Blotato.</p>
      <p className="mt-2 text-muted">
        Add <code className="font-mono text-ink">BLOTATO_API_KEY</code> in Vercel, then redeploy.
      </p>
    </div>
  );
}
