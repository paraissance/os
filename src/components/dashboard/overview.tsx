import Link from "next/link";
import { Suspense, cache } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { businessHref } from "@/lib/business-href";
import { bookAttention, sortAttention, type Attention, type BusinessRecord } from "@/lib/business-model";
import { shortUrl } from "@/lib/business-view";
import { loadBook } from "@/lib/businesses";
import { requestNow } from "@/lib/clock";
import { envStatus } from "@/lib/env";
import { dayKey } from "@/lib/format";
import { listBusinesses, liveListAttention, settle } from "@/lib/os-analytics";
import { getSettings } from "@/lib/settings";
import { checkSite, homeAddress } from "@/lib/site-check";
import { loadAllTraffic } from "@/lib/traffic";
import { SPANS, daysEnding, type Span, type Traffic } from "@/lib/traffic-model";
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

/** "Live" or "Problem" in a small pill, the dot carrying the colour. `dark` is for the black card, where the words stay white. */
function SiteState({ state, title, dark = false }: { state: "live" | "down" | "checking"; title?: string; dark?: boolean }) {
  return (
    <span
      className={cx(
        "flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold",
        dark ? "bg-white/10 text-white" : cx("bg-wash", state === "live" ? "text-live" : state === "down" ? "text-down" : "text-muted"),
      )}
      title={title}
    >
      <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", state === "live" ? "bg-live" : state === "down" ? "bg-down" : "animate-shimmer bg-line")} />
      {state === "live" ? "Live" : state === "down" ? "Problem" : "Checking"}
    </span>
  );
}

/** Each card checks its own website, so one slow site never holds up the page or the other cards. */
async function CardSite({ address, dark }: { address: string; dark?: boolean }) {
  await requireUser();
  const health = await siteHealth(address);
  return health.live ? <SiteState state="live" dark={dark} /> : <SiteState state="down" title={health.problem ?? undefined} dark={dark} />;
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

  // The business with the most visitors leads on a wide black card; the rest keep their order.
  const visitorsOf = (b: (typeof active)[number]) => traffic.get(b.id)?.current.visitors ?? 0;
  const top = active.length > 1 ? active.reduce((best, b) => (visitorsOf(b) > visitorsOf(best) ? b : best)) : null;
  const featured = top && visitorsOf(top) > 0 ? top : null;
  const cards = featured ? [featured, ...active.filter((b) => b !== featured)] : active;
  // The last card takes up the empty places of its row, so every row ends full (the featured card is two wide).
  const empty = (cols: number) => (cols - ((cards.length + (featured ? 1 : 0)) % cols)) % cols;
  const lastWide = cx(empty(2) > 0 && "@2xl:col-span-2", ["@5xl:col-span-1", "@5xl:col-span-2", "@5xl:col-span-3"][empty(3)]);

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
            {cards.map((b, i) => (
              <BusinessCard
                key={b.slug}
                business={b}
                span={span}
                visits={traffic.get(b.id)}
                lead={liveBySlug.get(b.slug)}
                featured={b === featured}
                className={b === featured ? "@2xl:col-span-2" : i === cards.length - 1 ? lastWide : undefined}
              />
            ))}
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

/** One business: its mark, name and website check, the period's visitors, and their shape along the bottom edge. `featured` is the wide black card. */
function BusinessCard({
  business: b,
  span,
  visits,
  lead,
  featured,
  className,
}: {
  business: BusinessRecord;
  span: Span;
  visits: Traffic | undefined;
  lead: { last30: { leads: number }; previous30: { leads: number } } | undefined;
  featured: boolean;
  className?: string;
}) {
  const domain = b.sites[0]?.domain ?? (b.websiteUrl ? shortUrl(b.websiteUrl) : null);
  const address = mainAddress(b);
  const soft = featured ? "text-white/70" : "text-muted";
  return (
    <li className={className}>
      <Link
        href={businessHref(b.slug)}
        className={cx("shine lift group flex h-full flex-col rounded-2xl p-5", featured ? "hero" : "bg-paper hover:bg-mist")}
      >
        <span className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={cx("flex size-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold", featured ? "border-white/25" : "border-hair")}
          >
            {initials(b.name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className={cx("block truncate font-extrabold leading-tight tracking-[-0.02em]", featured ? "text-2xl" : "text-lg")}>{b.name}</span>
            {domain ? <span className={cx("block truncate text-sm", soft)}>{domain}</span> : null}
          </span>
          {address ? (
            <Suspense fallback={<SiteState state="checking" dark={featured} />}>
              <CardSite address={address} dark={featured} />
            </Suspense>
          ) : null}
        </span>
        <span className="mt-auto flex items-end justify-between gap-3 pt-6">
          <span className="min-w-0">
            <span className={cx("block text-xs", soft)}>Visitors, {span} days</span>
            <span className="mt-1 flex items-center gap-2">
              <span className={cx("font-extrabold tabular-nums tracking-[-0.03em]", featured ? "text-5xl" : "text-3xl")}>
                {visits ? <CountUp value={visits.current.visitors} /> : "—"}
              </span>
              {visits ? <Delta current={visits.current.visitors} previous={visits.previous.visitors} days={span} className={featured ? "ring-1 ring-white/25" : undefined} /> : null}
            </span>
            {lead ? (
              <span className={cx("mt-1.5 flex items-center gap-2 text-sm", soft)}>
                <b className={cx("tabular-nums", featured ? "text-white" : "text-ink")}>{lead.last30.leads}</b> leads, 30 days
                <Delta current={lead.last30.leads} previous={lead.previous30.leads} className={featured ? "ring-1 ring-white/25" : undefined} />
              </span>
            ) : null}
          </span>
          <span
            aria-hidden="true"
            className={cx(
              "flex size-10 shrink-0 items-center justify-center rounded-xl text-base transition-transform duration-200 group-hover:translate-x-0.5",
              featured ? "bg-white text-black" : "bg-ink text-paper",
            )}
          >
            →
          </span>
        </span>
        {/* Along the bottom edge; flat when nothing was counted. */}
        <Sparkline values={visits?.days.map((d) => d.visitors) ?? Array<number>(span).fill(0)} className={cx("-mx-5 -mb-5 mt-4 w-[calc(100%+2.5rem)] max-w-none", featured ? "h-24" : "h-14")} />
      </Link>
    </li>
  );
}
