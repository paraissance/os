import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { BlotatoError, listChannels } from "@/lib/blotato";
import { loadBook } from "@/lib/businesses";
import { requestNow } from "@/lib/clock";
import { envStatus } from "@/lib/env";
import { dayKey } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { PUBLISHED_DAYS, STATS_DAYS, brandPosts, getSyncState, linkedChannelOwners, listBrands, type Brand } from "@/lib/social";
import { channelKey, groupByDay, groupPosts, platformLabel, profileUrl, suggestChannels, totals } from "@/lib/social-model";
import { CAMPAIGNS } from "@/lib/routines";
import { BrandAccountsForm, RemoveBrandButton } from "@/components/social/brand-accounts-form";
import { BrandBar, ConnectBlotato, Pill } from "@/components/social/brand-bar";
import { PostGrid, cardLimit } from "@/components/social/post-grid";
import { RunCampaign } from "@/components/social/run-campaign";
import { Out, Title } from "@/components/dashboard/ui";
import { Alert, PageHeader, Skeleton, buttonClass, cx } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Social Media" };

// The background refresh from Blotato runs after the page is sent and can take a minute.
export const maxDuration = 300;

/**
 * Social Media: each linked brand's accounts, one day of its schedule, the
 * last 7 days' numbers and the last 30 days' posts and videos, from JodyOS's
 * copy of Blotato (refreshed in the background). Anything more is a link to Blotato.
 * /social?b=<slug>&n=<how many published>; /social?add[=<slug>] links accounts.
 */
export default function SocialPage(props: PageProps<"/social">) {
  return (
    <>
      <PageHeader title="Social Media" />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-3xl" />}>
        <SocialBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const first =(v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const n = (v: number) => v.toLocaleString("en-US");
/** For a narrow tile: 1,234,567 wouldn't fit, 1.2M does. */
const short = (v: number) => (v < 1_000_000 ? n(v) : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v));

async function SocialBody({ searchParams }: { searchParams: PageProps<"/social">["searchParams"] }) {
  await requireUser();
  const sp = await searchParams;
  if (!envStatus().blotato) return <ConnectBlotato />;

  const now = requestNow();
  const [brands, state, { timezone }] = await Promise.all([listBrands(), getSyncState(), getSettings()]);

  const add = first(sp.add);
  const adding = add !== undefined || !brands.length;
  const current = brands.find((b) => b.business.slug === first(sp.b)) ?? brands[0];

  return (
    <div className="space-y-3">
      <BrandBar brands={brands} current={adding ? null : (current ?? null)} state={state} now={now}>
        <Pill href="/social?add" active={adding && !add}>
          + Add a brand
        </Pill>
      </BrandBar>
      {adding ? (
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Setup editSlug={add || null} brands={brands} />
        </Suspense>
      ) : current ? (
        <BrandView brand={current} now={now} timeZone={timezone} waiting={!state.lastSyncAt} limit={cardLimit(sp.n)} />
      ) : null}
    </div>
  );
}

/* ─── Linking accounts ────────────────────────────────────────────── */

async function Setup({ editSlug, brands }: { editSlug: string | null; brands: Brand[] }) {
  let channels;
  try {
    channels = await listChannels();
  } catch (e) {
    if (e instanceof BlotatoError) return <Alert tone="bad">{e.message}</Alert>;
    throw e;
  }
  const [book, owners] = await Promise.all([loadBook(), linkedChannelOwners()]);
  if (!book.businesses.length) return <Alert>Add a business first, on the Businesses page.</Alert>;
  const names = new Map(book.businesses.map((b) => [b.id, b.name]));
  const editing = editSlug ? book.businesses.find((b) => b.slug === editSlug) : undefined;
  const linked = new Set(brands.map((b) => b.business.id));
  const initial = editing ?? book.businesses.find((b) => !linked.has(b.id)) ?? book.businesses[0];

  return (
    <section className="animate-rise space-y-6">
      <h2 className="text-2xl font-extrabold tracking-[-0.02em]">{editing ? `${editing.name}: accounts` : "Add a brand"}</h2>
      <BrandAccountsForm
        initialId={initial.id}
        brands={book.businesses.map((b) => ({
          id: b.id,
          name: b.name,
          suggested: [...suggestChannels(b, channels)],
          linked: channels.filter((c) => owners.get(channelKey(c)) === b.id).map(channelKey),
        }))}
        channels={channels.map((c) => {
          const ownerId = owners.get(channelKey(c)) ?? null;
          return { key: channelKey(c), platform: c.platform, name: c.name, ownerId, ownerName: ownerId ? (names.get(ownerId) ?? null) : null };
        })}
      />
      {editing && linked.has(editing.id) ? <RemoveBrandButton businessId={editing.id} name={editing.name} /> : null}
    </section>
  );
}

/* ─── A brand ─────────────────────────────────────────────────────── */

/** "Wednesday 15 October" for a day key that is already in the owner's time zone. */
function dayTitle(key: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${key}T12:00:00Z`));
}

/** Everything beyond today's schedule and the last 30 days lives in Blotato. */
const BLOTATO_CALENDAR = "https://my.blotato.com/calendar";

async function BrandView({ brand, now, timeZone, waiting, limit }: { brand: Brand; now: Date; timeZone: string; waiting: boolean; limit: number }) {
  const { scheduled, published, recent, failed } = await brandPosts(brand.accounts, now);
  const t = totals(recent);
  const today = dayKey(now, timeZone);
  // One day only: today's posts, or the next day that has some.
  const next = groupByDay(scheduled, timeZone)[0] ?? null;
  const todayCount = next?.key === today ? next.posts.length : 0;
  const slug = brand.business.slug;

  return (
    <article aria-label={brand.business.name} className="space-y-3">
      <header className="hero shine flex animate-rise flex-wrap items-center justify-between gap-4 rounded-3xl p-6 sm:p-8">
        <h2 className="min-w-0 text-4xl font-extrabold leading-[0.95] tracking-[-0.04em] sm:text-5xl">{brand.business.name}</h2>
        <Link href={`/social?add=${slug}`} className={buttonClass("hero")}>
          Change accounts
        </Link>
      </header>

      {/* The accounts, the numbers and the sections below share one six-column grid, so their edges line up. */}
      <ul aria-label="Accounts" className={cx("stagger", SIX_COLUMNS)}>
        {brand.accounts.map((a) => (
          <AccountCell key={a.id} account={a} />
        ))}
      </ul>

      {waiting ? <Alert>Getting the posts from Blotato…</Alert> : null}

      <section className="pt-7">
        <Title>Last {STATS_DAYS} days</Title>
        <div className={cx("stagger", SIX_COLUMNS)}>
          <Stat label="Scheduled today" value={todayCount} />
          <Stat label="Published" value={t.posts} />
          <Stat label="Views" value={t.views} />
          <Stat label="Likes" value={t.likes} />
          <Stat label="Comments" value={t.comments} />
          <Stat label="Failed" value={failed.length} dark={failed.length > 0} />
        </div>
      </section>

      {envStatus().campaignRoutine && Object.hasOwn(CAMPAIGNS, slug) ? <RunCampaign brand={slug} /> : null}

      <section className="reveal pt-7">
        <Title
          note={
            <Out href={BLOTATO_CALENDAR} className="font-semibold text-ink">
              Full calendar
            </Out>
          }
        >
          {!next || next.key === today ? "Scheduled today" : `Next up: ${dayTitle(next.key)}`}
        </Title>
        {next ? (
          <PostGrid groups={groupPosts(next.posts, timeZone)} timeZone={timeZone} />
        ) : (
          <p className="rounded-3xl bg-wash px-6 py-5 text-muted">Nothing scheduled.</p>
        )}
      </section>

      {failed.length ? (
        <section className="reveal pt-7">
          <Title>Failed</Title>
          <PostGrid groups={failed.map((p) => [p])} timeZone={timeZone} />
        </section>
      ) : null}

      {published.length ? (
        <section className="reveal pt-7">
          <Title note={`Last ${PUBLISHED_DAYS} days`}>Published</Title>
          <PostGrid groups={groupPosts(published, timeZone)} timeZone={timeZone} limit={limit} more={`/social?b=${slug}`} />
        </section>
      ) : null}
    </article>
  );
}

const SIX_COLUMNS = "grid grid-cols-2 gap-3 sm:grid-cols-3 @5xl:grid-cols-6";

/** One account in a cell the same size as the rest: the platform on top, the name under it. */
function AccountCell({ account }: { account: Brand["accounts"][number] }) {
  const url = profileUrl(account);
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-muted">
        {platformLabel(account.platform)}
        {url ? <span aria-hidden="true">↗</span> : null}
      </span>
      <span className="mt-1 block truncate text-[13px] font-semibold" title={account.name}>
        {account.name}
      </span>
    </>
  );
  return (
    <li>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="shine lift block h-full rounded-2xl bg-wash p-4 hover:bg-mist">
          {body}
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : (
        <div className="h-full rounded-2xl bg-wash p-4">{body}</div>
      )}
    </li>
  );
}

function Stat({ label, value, dark = false }: { label: string; value: number; dark?: boolean }) {
  return (
    <div className={cx("min-w-0 rounded-2xl p-4", dark ? "bg-ink text-paper" : "bg-wash")}>
      <p className={cx("text-sm font-semibold", dark ? "text-paper/80" : "text-muted")}>{label}</p>
      <p className="mt-2 text-3xl font-extrabold tabular-nums tracking-[-0.03em]" title={n(value)}>
        {short(value)}
      </p>
    </div>
  );
}
