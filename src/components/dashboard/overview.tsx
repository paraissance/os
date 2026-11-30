import Link from "next/link";
import { Suspense, cache, type ReactNode } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { businessHref } from "@/lib/business-href";
import { bookAttention, sortAttention, type Attention } from "@/lib/business-model";
import { shortUrl } from "@/lib/business-view";
import { loadBook } from "@/lib/businesses";
import { requestNow } from "@/lib/clock";
import { envStatus } from "@/lib/env";
import { dayKey } from "@/lib/format";
import { listBusinesses, liveListAttention, settle } from "@/lib/os-analytics";
import { getSettings } from "@/lib/settings";
import { checkSite, homeAddress } from "@/lib/site-check";
import { loadAllTraffic } from "@/lib/traffic";
import { SPANS, daysEnding, type Span } from "@/lib/traffic-model";
import { Delta, Sparkline } from "@/components/business-bits";
import { CountUp } from "@/components/motion/count-up";
import { Icon } from "@/components/ui/icon";
import { EmptyState, Skeleton, buttonClass, cx } from "@/components/ui/primitives";
import { mainAddress } from "./business-page";
import { AttentionList, SpanPills, Title } from "./ui";
import { VisitorsChart } from "./visitors-chart";

/** One check per website per page load, shared by its card and the Websites ring. Called with the address alone: the cache keys on every argument. */
const siteHealth = cache((address: string) => checkSite(address, requestNow()));

const total = (ns: number[]) => ns.reduce((a, n) => a + n, 0);

/**
 * The dashboard home: the businesses and what needs doing, nothing else.
 * Money has its own page (/spending); Ask Jody Core sits under the greeting;
 * each business's magic links are on its own page.
 */
export function Overview({ span }: { span: Span }) {
  return (
    <div className="space-y-6">
      {/* Usually empty, so no placeholder that would only flash and vanish. */}
      <Suspense fallback={null}>
        <Attention />
      </Suspense>
      <Suspense
        fallback={
          <div className="space-y-6">
            <Skeleton className="h-80 rounded-3xl" />
            <Skeleton className="h-96 rounded-3xl" />
          </div>
        }
      >
        <BusinessCards span={span} />
      </Suspense>
    </div>
  );
}
/** Live numbers from OS Analytics, when it is connected; null otherwise. */
async function liveList() {
  return envStatus().osAnalytics ? settle(listBusinesses) : null;
}

/** Business things only: renewals and payments coming due, and (when connected) big lead drops. Hidden when there's nothing. */
async function Attention() {
  await requireUser();
  const now = requestNow();
  const [book, live] = await Promise.all([loadBook(), liveList()]);

  const items: Attention[] = [...bookAttention(book, now)];
  if (live?.ok) {
    // Only businesses that also exist in JodyOS: their tab is where the link goes.
    const names = new Map(book.businesses.map((b) => [b.slug, b.name]));
    items.push(...liveListAttention({ ...live.data, businesses: live.data.businesses.filter((b) => names.has(b.slug)) }, names));
  }
  if (!items.length) return null;

  const sorted = sortAttention(items);
  return (
    <section>
      <Title count={sorted.length}>Needs attention</Title>
      <AttentionList items={sorted} empty="Nothing needs you right now." />
    </section>
  );
}

/** "Live" or "Problem" in a small white pill, the dot carrying the colour. */
function SiteState({ state, title }: { state: "live" | "down" | "checking"; title?: string }) {
  return (
    <span
      className={cx(
        "flex shrink-0 items-center gap-1.5 rounded-full bg-wash px-2.5 py-1 text-xs font-bold",
        state === "live" ? "text-live" : state === "down" ? "text-down" : "text-muted",
      )}
      title={title}
    >
      <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", state === "live" ? "bg-live" : state === "down" ? "bg-down" : "animate-shimmer bg-line")} />
      {state === "live" ? "Live" : state === "down" ? "Problem" : "Checking"}
    </span>
  );
}

/** Each card checks its own website, so one slow site never holds up the page or the other cards. */
async function CardSite({ address }: { address: string }) {
  await requireUser();
  const health = await siteHealth(address);
  return health.live ? <SiteState state="live" /> : <SiteState state="down" title={health.problem ?? undefined} />;
}

/** A ring cut into one piece per website: black for live, red for a problem. Its words sit beside it. */
function SiteRing({ live, down }: { live: number; down: number }) {
  const count = live + down;
  const size = 132;
  const r = 54;
  const c = size / 2;
  const gap = count > 1 ? 4 : 0;
  const point = (deg: number) => `${c + r * Math.sin((deg * Math.PI) / 180)} ${c - r * Math.cos((deg * Math.PI) / 180)}`;
  const piece = 360 / Math.max(1, count);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="size-32 shrink-0">
      <circle cx={c} cy={c} r={38} fill="none" className="text-hair" stroke="currentColor" strokeWidth="1" />
      <circle cx={c} cy={c} r={30} fill="none" className="text-hair" stroke="currentColor" strokeWidth="1" strokeDasharray="1 4" />
      {count === 1 ? (
        <circle cx={c} cy={c} r={r} fill="none" className={live ? "text-ink" : "text-down"} stroke="currentColor" strokeWidth="12" />
      ) : (
        Array.from({ length: count }, (_, i) => {
          const from = i * piece + gap / 2;
          const to = (i + 1) * piece - gap / 2;
          return (
            <path
              key={i}
              d={`M${point(from)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${point(to)}`}
              fill="none"
              className={i < live ? "text-ink" : "text-down"}
              stroke="currentColor"
              strokeWidth="12"
            />
          );
        })
      )}
    </svg>
  );
}

function WebsitesCardView({ checks }: { checks: { host: string; live: boolean }[] | null }) {
  const live = checks?.filter((h) => h.live).length ?? 0;
  const down = checks ? checks.length - live : 0;
  const problems = checks?.filter((h) => !h.live).map((h) => h.host) ?? [];
  return (
    <section aria-label="Websites" className="flex min-w-0 flex-col rounded-3xl bg-wash p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Websites</h2>
        <Icon className="text-muted">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </Icon>
      </div>
      <p className="mt-2 flex items-baseline gap-2">
        {checks ? (
          <span className="text-4xl font-extrabold tabular-nums tracking-[-0.03em]">{checks.length ? Math.round((live / checks.length) * 100) : 0}%</span>
        ) : (
          <span aria-hidden="true" className="inline-block h-9 w-20 animate-shimmer rounded-full bg-mist align-middle" />
        )}
        <span className="text-sm text-muted">{checks ? "live now" : "Checking"}</span>
      </p>
      <div className="mt-5 flex items-center justify-between gap-4">
        <ul className="min-w-0 flex-1 space-y-3 text-sm">
          <li className="flex items-center gap-2.5">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-ink" />
            Live
            <span className="ml-auto font-bold tabular-nums">{checks ? live : "–"}</span>
          </li>
          <li className="flex items-center gap-2.5" title={problems.join(", ") || undefined}>
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-down" />
            Problem
            <span className={cx("ml-auto font-bold tabular-nums", down > 0 && "text-down")}>{checks ? down : "–"}</span>
          </li>
        </ul>
        <div className="relative">
          {checks ? <SiteRing live={live} down={down} /> : <span aria-hidden="true" className="block size-32 animate-shimmer rounded-full border-[12px] border-mist" />}
          {checks ? (
            <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-xl font-extrabold tabular-nums">
              {live}
              <span className="text-muted">/{checks.length}</span>
            </span>
          ) : null}
        </div>
      </div>
      <span aria-hidden="true" className="min-h-6 flex-1" />
      <Link href="/websites" className={buttonClass("light", "self-start")}>
        All websites <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}

/** Fills in once every website has answered; the rest of the page doesn't wait for it. */
async function WebsitesCard({ addresses }: { addresses: string[] }) {
  await requireUser();
  const checks = await Promise.all(addresses.map((a) => siteHealth(a)));
  return <WebsitesCardView checks={checks.map((h, i) => ({ host: homeAddress(addresses[i])?.hostname ?? addresses[i], live: h.live }))} />;
}

/** "AR" for Allen Realtors: the mark in a card's corner. */
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /^[a-z0-9]/i.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** Read-only: businesses are added and edited on the Businesses page. */
async function BusinessCards({ span }: { span: Span }) {
  await requireUser();
  const [book, live, settings] = await Promise.all([loadBook(), liveList(), getSettings()]);
  if (!book.businesses.length) return <EmptyState title="No businesses yet." />;
  const today = requestNow();
  const traffic = await loadAllTraffic(today, settings.timezone, span);
  const liveBySlug = new Map(live?.ok ? live.data.businesses.map((b) => [b.slug, b]) : []);
  const active = book.businesses.filter((b) => b.status === "active");
  const paused = book.businesses.filter((b) => b.status !== "active");

  const sites = book.businesses.reduce((n, b) => n + b.sites.length, 0);
  const counted = active.flatMap((b) => traffic.get(b.id) ?? []);
  const days = daysEnding(dayKey(today, settings.timezone), span).map((date, i) => ({ date, visitors: total(counted.map((t) => t.days[i]?.visitors ?? 0)) }));
  const before = days.map((_, i) => total(counted.map((t) => t.previousDays[i] ?? 0)));
  const visitors = { now: total(counted.map((t) => t.current.visitors)), before: total(counted.map((t) => t.previous.visitors)) };
  const addresses = active.flatMap((b) => mainAddress(b) ?? []);
  const leads = active.flatMap((b) => liveBySlug.get(b.slug) ?? []);
  const leadsNow = total(leads.map((l) => l.last30.leads));

  return (
    <>
      {active.length ? (
        <div className={cx("grid grid-cols-[minmax(0,1fr)] gap-4", addresses.length > 0 && "@3xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]")}>
          <section aria-label="Visitors" className="reveal min-w-0 rounded-3xl bg-wash p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Visitors</h2>
              <SpanPills span={span} href={(s) => (s === SPANS[0] ? "/" : `/?days=${s}`)} />
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3">
              <p className="flex items-center gap-2.5">
                <span className="text-4xl font-extrabold tabular-nums tracking-[-0.03em]">
                  <CountUp value={visitors.now} />
                </span>
                {visitors.now || visitors.before ? <Delta current={visitors.now} previous={visitors.before} days={span} /> : null}
              </p>
              {leads.length ? (
                <p className="flex items-center gap-2.5 border-l border-hair pl-6">
                  <span className="text-2xl font-extrabold tabular-nums tracking-[-0.02em]">
                    <CountUp value={leadsNow} />
                  </span>
                  <span className="text-sm text-muted">leads, 30 days</span>
                  <Delta current={leadsNow} previous={total(leads.map((l) => l.previous30.leads))} />
                </p>
              ) : null}
            </div>
            <VisitorsChart days={days} before={before} span={span} />
          </section>
          {addresses.length ? (
            <Suspense fallback={<WebsitesCardView checks={null} />}>
              <WebsitesCard addresses={addresses} />
            </Suspense>
          ) : null}
        </div>
      ) : null}

      <section className="reveal rounded-3xl bg-wash p-4 sm:p-6">
        <Title count={active.length} note={`${sites} website${sites === 1 ? "" : "s"}`}>
          Your businesses
        </Title>
        {active.length ? (
          <ul className="stagger grid grid-cols-[minmax(0,1fr)] gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
            {active.map((b) => {
              const lb = liveBySlug.get(b.slug);
              const domain = b.sites[0]?.domain ?? (b.websiteUrl ? shortUrl(b.websiteUrl) : null);
              const address = mainAddress(b);
              const visits = traffic.get(b.id);
              return (
                <li key={b.slug}>
                  <Link href={businessHref(b.slug)} className="shine lift group flex h-full flex-col rounded-2xl bg-paper p-5 hover:bg-mist">
                    <span className="flex items-start justify-between gap-3">
                      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full border border-hair text-sm font-bold">
                        {initials(b.name)}
                      </span>
                      {address ? (
                        <Suspense fallback={<SiteState state="checking" />}>
                          <CardSite address={address} />
                        </Suspense>
                      ) : null}
                    </span>
                    <span className="mt-4 text-lg font-extrabold leading-tight tracking-[-0.02em]">{b.name}</span>
                    {domain ? <span className="mt-0.5 truncate text-sm text-muted">{domain}</span> : null}
                    <span className="mt-auto flex items-end gap-3 pt-5">
                      <span className="min-w-0 flex-1 space-y-1.5">
                        <Stat label={`Visitors, ${span} days`}>
                          {visits ? (
                            <>
                              <CountUp value={visits.current.visitors} />
                              <Sparkline values={visits.days.map((d) => d.visitors)} />
                            </>
                          ) : (
                            <span className="font-semibold text-muted">—</span>
                          )}
                        </Stat>
                        {lb ? (
                          <Stat label="Leads, 30 days">
                            <CountUp value={lb.last30.leads} />
                            <Delta current={lb.last30.leads} previous={lb.previous30.leads} />
                          </Stat>
                        ) : null}
                      </span>
                      <span
                        aria-hidden="true"
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink text-base text-paper transition-transform duration-200 group-hover:translate-x-0.5"
                      >
                        →
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No active businesses." />
        )}
        {paused.length ? (
          <p className="mt-4 px-1 text-sm text-muted">
            Paused for now:{" "}
            {paused.map((b, i) => (
              <span key={b.slug}>
                {i ? ", " : ""}
                <Link href={businessHref(b.slug)} className="font-semibold text-ink underline decoration-1 underline-offset-4">
                  {b.name}
                </Link>
              </span>
            ))}
          </p>
        ) : null}
      </section>
    </>
  );
}

/** A label over a number, on a business's card. */
function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="block">
      <span className="block truncate text-xs text-muted">{label}</span>
      <span className="mt-0.5 flex min-h-6 min-w-0 items-center gap-2 font-bold tabular-nums">{children}</span>
    </span>
  );
}
