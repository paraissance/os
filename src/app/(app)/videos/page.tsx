import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { requestNow } from "@/lib/clock";
import { envStatus } from "@/lib/env";
import { getSettings } from "@/lib/settings";
import { VIDEO_DAYS, getSyncState, isRunning, isStale, listBrands, videoPosts } from "@/lib/social";
import { groupPosts, totals } from "@/lib/social-model";
import { HeroStats } from "@/components/dashboard/ui";
import { BrandBar, ConnectBlotato, Pill } from "@/components/social/brand-bar";
import { PostGrid, cardLimit } from "@/components/social/post-grid";
import { PageHeader, Skeleton, buttonClass, pillTrack } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Videos" };

// The background refresh from Blotato runs after the page is sent and can take a minute.
export const maxDuration = 300;

/**
 * Videos: each brand's published and scheduled video posts from JodyOS's copy
 * of Blotato, played straight from Blotato's files.
 * /videos?b=<slug>&show=scheduled&n=<how many>
 */
export default function VideosPage(props: PageProps<"/videos">) {
  return (
    <>
      <PageHeader title="Videos" />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-3xl" />}>
        <VideosBody searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

const n = (v: number) => v.toLocaleString("en-US");

async function VideosBody({ searchParams }: { searchParams: PageProps<"/videos">["searchParams"] }) {
  await requireUser();
  const sp = await searchParams;
  if (!envStatus().blotato) return <ConnectBlotato />;

  const now = requestNow();
  const [brands, state, { timezone }] = await Promise.all([listBrands(), getSyncState(), getSettings()]);
  const brand = brands.find((b) => b.business.slug === sp.b) ?? brands[0];
  if (!brand) {
    return (
      <Link href="/social?add" className={buttonClass("primary")}>
        Add a brand
      </Link>
    );
  }

  const posts = await videoPosts(brand.accounts, now);
  const published = groupPosts(posts.published, timezone);
  const scheduled = groupPosts(posts.scheduled, timezone);
  const t = totals(posts.published);

  const upcoming = sp.show === "scheduled";
  const videos = upcoming ? scheduled : published;
  const here = `/videos?b=${brand.business.slug}`;

  return (
    <div className="space-y-3">
      <BrandBar path="/videos" brands={brands} current={brand} state={state} now={now} />
      <HeroStats
        title={brand.business.name}
        stats={[
          { label: "Published", value: n(published.length), note: `Last ${VIDEO_DAYS} days` },
          { label: "Scheduled", value: n(scheduled.length) },
          { label: "Views", value: n(t.views) },
          { label: "Likes", value: n(t.likes) },
        ]}
      />
      <nav aria-label="Show" className={pillTrack}>
        <Pill href={here} active={!upcoming}>
          Published
        </Pill>
        <Pill href={`${here}&show=scheduled`} active={upcoming}>
          Scheduled
        </Pill>
      </nav>

      {videos.length ? (
        <PostGrid groups={videos} timeZone={timezone} limit={cardLimit(sp.n)} more={`${here}${upcoming ? "&show=scheduled" : ""}`} />
      ) : (
        <p className="rounded-3xl bg-wash px-6 py-5 text-muted">{isRunning(state, now) || isStale(state, now) ? "Getting the videos from Blotato…" : "No videos."}</p>
      )}
    </div>
  );
}
