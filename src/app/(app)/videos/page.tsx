import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { requestNow } from "@/lib/clock";
import { envStatus } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { VIDEO_DAYS, getSyncState, isRunning, isStale, listBrands, videoPosts } from "@/lib/social";
import { groupVideos, platformLabel, totals, type PostRow, type Video } from "@/lib/social-model";
import { HeroStats, LinkPills } from "@/components/dashboard/ui";
import { BrandBar, ConnectBlotato, Pill } from "@/components/social/brand-bar";
import { Badge, PageHeader, Skeleton, buttonClass, pillTrack } from "@/components/ui/primitives";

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

/** Every card loads its video's first frame, so they come a few at a time. */
const STEP = 12;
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
  const published = groupVideos(posts.published, timezone);
  const scheduled = groupVideos(posts.scheduled, timezone);
  const t = totals(posts.published);

  const upcoming = sp.show === "scheduled";
  const videos = upcoming ? scheduled : published;
  const limit = Math.max(STEP, Number(sp.n) || 0);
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
        <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 @5xl:grid-cols-4">
          {videos.slice(0, limit).map((v) => (
            <VideoCard key={v.posts[0].id} video={v} timeZone={timezone} />
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl bg-wash px-6 py-5 text-muted">{isRunning(state, now) || isStale(state, now) ? "Getting the videos from Blotato…" : "No videos."}</p>
      )}
      {videos.length > limit ? (
        <Link href={`${here}${upcoming ? "&show=scheduled" : ""}&n=${limit + STEP}`} scroll={false} className={buttonClass("secondary")}>
          Show more
        </Link>
      ) : null}
    </div>
  );
}

/** One video, played in place, with every platform it went to. */
function VideoCard({ video, timeZone }: { video: Video<PostRow>; timeZone: string }) {
  const [first] = video.posts;
  const t = totals(video.posts);
  const links = video.posts.flatMap((p) => (p.postUrl ? [{ label: platformLabel(p.platform), url: p.postUrl }] : []));
  return (
    <li className="flex min-w-0 flex-col rounded-3xl bg-wash p-2">
      {/* #t: iPhones show a blank box until a video is asked for a moment in it. */}
      <video src={`${video.url}#t=0.1`} controls playsInline preload="metadata" aria-label={first.text.slice(0, 80) || "Video"} className="aspect-[9/16] w-full rounded-2xl bg-black" />
      <div className="flex flex-1 flex-col gap-2 p-2">
        <p className="text-xs tabular-nums text-muted">{formatDateTime(first.postTime, timeZone)}</p>
        <p className="line-clamp-2 text-sm font-semibold">{first.text}</p>
        {video.posts.some((p) => p.metrics) ? (
          <p className="text-sm tabular-nums">
            {n(t.views)} views · {n(t.likes)} likes
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2">
          {links.length ? <LinkPills links={links} /> : null}
          {video.posts.map((p) => (p.postUrl ? null : <Badge key={p.id}>{platformLabel(p.platform)}</Badge>))}
        </div>
      </div>
    </li>
  );
}
