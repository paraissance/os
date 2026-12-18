import Link from "next/link";
import { formatDateTime } from "@/lib/format";
import { platformLabel, totals, type PostRow } from "@/lib/social-model";
import { LinkPills } from "@/components/dashboard/ui";
import { Badge, buttonClass } from "@/components/ui/primitives";

/** Every card loads its picture or its video's first frame, so they come a few at a time. */
export const STEP = 12;
const n = (v: number) => v.toLocaleString("en-US");

/** The `?n=` of a page with a "Show more". */
export const cardLimit = (param: string | string[] | undefined) => Math.max(STEP, Number(param) || 0);

/** Posts as cards; each group is one post and everywhere it went. `more` is the page's address, for "Show more". */
export function PostGrid({ groups, timeZone, limit = STEP, more }: { groups: PostRow[][]; timeZone: string; limit?: number; more?: string }) {
  return (
    <div className="space-y-3">
      <ul className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3 @5xl:grid-cols-4">
        {groups.slice(0, limit).map((posts) => (
          <PostCard key={posts[0].id} posts={posts} timeZone={timeZone} />
        ))}
      </ul>
      {more && groups.length > limit ? (
        <Link href={`${more}&n=${limit + STEP}`} scroll={false} className={buttonClass("secondary")}>
          Show more
        </Link>
      ) : null}
    </div>
  );
}

function PostCard({ posts, timeZone }: { posts: PostRow[]; timeZone: string }) {
  const [first] = posts;
  const t = totals(posts);
  const links = posts.flatMap((p) => (p.postUrl ? [{ label: platformLabel(p.platform), url: p.postUrl }] : []));
  const hasMedia = Boolean(first.videoUrl || first.imageUrl);
  return (
    <li className="flex min-w-0 flex-col rounded-3xl bg-wash p-2">
      <Media post={first} />
      <div className="flex flex-1 flex-col gap-2 p-2">
        <p className="text-xs tabular-nums text-muted">{formatDateTime(first.postTime, timeZone)}</p>
        {hasMedia ? <p className="line-clamp-2 text-sm font-semibold">{first.text}</p> : null}
        {posts.map((p) => (p.errorMessage ? <p key={p.id} className="break-words text-sm">{p.errorMessage}</p> : null))}
        {posts.some((p) => p.metrics) ? (
          <p className="text-sm tabular-nums">
            {n(t.views)} views · {n(t.likes)} likes
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2">
          {links.length ? <LinkPills links={links} /> : null}
          {posts.map((p) => (p.postUrl ? null : <Badge key={p.id}>{platformLabel(p.platform)}</Badge>))}
        </div>
      </div>
    </li>
  );
}

/** The video, the whole picture on a blurred copy of itself, or the words when there is neither. */
function Media({ post }: { post: PostRow }) {
  const label = post.text.trim().slice(0, 80);
  if (post.videoUrl) {
    // #t: iPhones show a blank box until a video is asked for a moment in it.
    return <video src={`${post.videoUrl}#t=0.1`} controls playsInline preload="metadata" aria-label={label || "Video"} className="aspect-[9/16] w-full rounded-2xl bg-black" />;
  }
  if (post.imageUrl) {
    return (
      <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-black">
        {/* eslint-disable @next/next/no-img-element -- Blotato's files are already small; no need to pay for resizing them */}
        <img src={post.imageUrl} alt="" loading="lazy" className="absolute inset-0 size-full scale-125 object-cover opacity-60 blur-2xl" />
        <img src={post.imageUrl} alt={label || "Picture"} loading="lazy" className="absolute inset-0 size-full object-contain" />
        {/* eslint-enable @next/next/no-img-element */}
      </div>
    );
  }
  return (
    <div className="aspect-[9/16] overflow-hidden rounded-2xl bg-paper p-4">
      <p className="line-clamp-[10] whitespace-pre-line break-words font-semibold">{post.text.trim() || "(no text)"}</p>
    </div>
  );
}
