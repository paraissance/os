import { describe, expect, it } from "vitest";
import { toPost } from "@/lib/blotato";
import { channelKey, groupByDay, groupPosts, normalizeMetrics, parseChannelKey, profileUrl, suggestChannels, totals, type Channel } from "@/lib/social-model";

const ch = (accountId: string, platform: string, name: string, handle: string | null = null, subaccountId = ""): Channel => ({ accountId, subaccountId, platform, name, handle });

const channels: Channel[] = [
  ch("1", "instagram", "@example_leads", "example_leads"),
  ch("2", "twitter", "@ExmplLeads", "ExmplLeads"),
  ch("3", "pinterest", "@xmplelds", "xmplelds"),
  ch("4", "youtube", "Sam Rivers (Example Leads)"),
  ch("5", "facebook", "Example Leads", null, "9000001"),
  ch("5", "facebook", "Other Brand", null, "9000002"),
  ch("6", "tiktok", "@exl_leads", "exl_leads"),
  ch("7", "instagram", "@otherbrand", "otherbrand"),
];

describe("matching accounts to a business", () => {
  it("ticks the accounts that look like the business, and not the others", () => {
    const business = {
      name: "Example Leads",
      slug: "ex-leads",
      links: [
        { url: "https://www.tiktok.com/@exl_leads", kind: "social" },
        { url: "https://www.facebook.com/9000001", kind: "social" },
        { url: "https://example.com/about", kind: "page" },
      ],
    };
    const keys = suggestChannels(business, channels);
    expect([...keys].sort()).toEqual(["1:", "2:", "3:", "4:", "5:9000001", "6:"].sort());
  });

  it("keys channels and reads keys back, refusing anything odd", () => {
    expect(channelKey({ accountId: "5", subaccountId: "9000001" })).toBe("5:9000001");
    expect(parseChannelKey("5:9000001")).toEqual({ accountId: "5", subaccountId: "9000001" });
    expect(parseChannelKey("5:")).toEqual({ accountId: "5", subaccountId: "" });
    expect(parseChannelKey("5:<script>")).toBeNull();
  });

  it("links to the profile when it can", () => {
    expect(profileUrl({ platform: "instagram", handle: "example_leads", subaccountId: "" })).toBe("https://www.instagram.com/example_leads/");
    expect(profileUrl({ platform: "tiktok", handle: "@exl_leads", subaccountId: "" })).toBe("https://www.tiktok.com/@exl_leads");
    expect(profileUrl({ platform: "facebook", handle: null, subaccountId: "9000001" })).toBe("https://www.facebook.com/9000001");
    expect(profileUrl({ platform: "youtube", handle: null, subaccountId: "" })).toBeNull();
  });
});

describe("numbers", () => {
  it("boils Blotato's metric names down and ignores junk", () => {
    expect(normalizeMetrics({ viewsCount: "120", likesCount: "4", commentsCount: "1", sharesCount: "0", reachCount: "90" })).toEqual({ views: 120, likes: 4, comments: 1, shares: 0, reach: 90 });
    expect(normalizeMetrics({ playsCount: "33", repliesCount: "2" })).toEqual({ views: 33, comments: 2 });
    expect(normalizeMetrics({ viewsCount: "lots", likesCount: "-3" })).toBeNull();
    expect(normalizeMetrics({})).toBeNull();
    expect(normalizeMetrics(null)).toBeNull();
  });

  it("adds up posts", () => {
    const posts = [{ metrics: { views: 100, likes: 5 } }, { metrics: { views: 50, comments: 2 } }, { metrics: { views: 300, likes: 1 } }, { metrics: null }];
    expect(totals(posts)).toEqual({ posts: 4, views: 450, likes: 6, comments: 2, shares: 0 });
  });
});

describe("schedule", () => {
  const at = (iso: string) => ({ postTime: new Date(iso) });

  it("groups posts by day in the owner's time zone, in order", () => {
    const posts = [at("2026-10-15T12:00:00Z"), at("2026-10-16T03:00:00Z"), at("2026-10-17T10:00:00Z")];
    // 03:00 UTC on the 16th is still the evening of the 15th in Los Angeles.
    expect(groupByDay(posts, "America/Los_Angeles").map((g) => [g.key, g.posts.length])).toEqual([
      ["2026-10-15", 2],
      ["2026-10-17", 1],
    ]);
    expect(groupByDay(posts, "UTC").map((g) => g.key)).toEqual(["2026-10-15", "2026-10-16", "2026-10-17"]);
  });
});

describe("post cards", () => {
  const at = (id: string, platform: string, iso: string, text: string, file: string) => ({
    id,
    platform,
    accountName: "@example",
    postTime: new Date(iso),
    text,
    videoUrl: file.endsWith(".mp4") ? file : null,
    imageUrl: file.endsWith(".png") ? file : null,
  });

  it("shows a post sent to several platforms once", () => {
    const posts = [
      at("a", "instagram", "2026-10-17T16:06:00Z", "Tip one", "a.mp4"),
      at("b", "tiktok", "2026-10-17T16:02:00Z", "Tip one ", "b.mp4"), // the same video, stored again for another platform
      at("c", "linkedin", "2026-10-17T16:00:00Z", "Tip one", "c.png"), // a picture with the same words
      at("d", "instagram", "2026-10-16T16:00:00Z", "Tip one", "d.mp4"), // another day
      at("e", "instagram", "2026-10-16T15:00:00Z", " ", "e.png"),
      at("f", "facebook", "2026-10-16T14:00:00Z", " ", "f.png"), // no caption to match on
      at("g", "facebook", "2026-10-16T13:00:00Z", "Our story", "g.png"),
      at("h", "facebook", "2026-10-16T12:00:00Z", "Our story", "h.png"), // the same account again: another story
      at("i", "instagram", "2026-10-16T11:00:00Z", "Our story", "i.png"),
    ];
    expect(groupPosts(posts, "UTC").map((g) => g.map((p) => p.id).join(""))).toEqual(["ab", "c", "d", "e", "f", "gi", "h"]);
  });
});

describe("reading Blotato posts", () => {
  const base = { id: "p1", postTime: "2026-10-15T10:00:00.000Z", platform: "instagram", text: "Hello", mediaUrls: ["https://cdn.example/a.jpg"], account: { id: 1, name: "ex" } };

  it("reads scheduled, published and failed posts", () => {
    expect(toPost({ ...base, state: { type: "scheduled" } })).toMatchObject({ id: "p1", accountId: "1", subaccountId: "", status: "scheduled", mediaCount: 1, metrics: null });
    const published = toPost({
      ...base,
      account: { id: "5", name: "Login", subaccount: { id: "9000001", name: "Example Leads" } },
      state: { type: "published", postUrl: "https://instagram.com/p/abc", analytics: { latest: { fetchedAt: "2026-10-15T11:00:00Z", metrics: { viewsCount: "12" } } } },
    });
    expect(published).toMatchObject({ subaccountId: "9000001", accountName: "Example Leads", postUrl: "https://instagram.com/p/abc", metrics: { views: 12 } });
    expect(toPost({ ...base, state: { type: "failed", errorMessage: "Token expired" } })).toMatchObject({ status: "failed", errorMessage: "Token expired" });
  });

  it("finds the video among the files", () => {
    const withMedia = (mediaUrls: string[] | null) => toPost({ ...base, mediaUrls, state: { type: "scheduled" } })?.videoUrl;
    expect(withMedia(["https://cdn.example/cover.jpeg", "https://cdn.example/Clip.MP4?v=2"])).toBe("https://cdn.example/Clip.MP4?v=2");
    expect(withMedia(["https://cdn.example/a.jpg"])).toBeNull();
    expect(withMedia(["javascript:alert(1)//a.mp4", "not a link.mp4"])).toBeNull();
    expect(withMedia(null)).toBeNull();
  });

  it("finds the first picture when there is no video", () => {
    const withMedia = (mediaUrls: string[]) => toPost({ ...base, mediaUrls, state: { type: "scheduled" } })?.imageUrl;
    expect(withMedia(["https://cdn.example/One.JPEG", "https://cdn.example/two.png"])).toBe("https://cdn.example/One.JPEG");
    expect(withMedia(["https://cdn.example/cover.jpeg", "https://cdn.example/clip.mp4"])).toBeNull();
    expect(withMedia(["javascript:alert(1)//a.png", "https://cdn.example/file.pdf"])).toBeNull();
  });

  it("drops unsafe links and skips posts it can't read", () => {
    expect(toPost({ ...base, state: { type: "published", postUrl: "javascript:alert(1)" } })?.postUrl).toBeNull();
    expect(toPost({ ...base, postTime: "not a date", state: { type: "scheduled" } })).toBeNull();
    expect(toPost({ ...base, state: { type: "draft" } })).toBeNull();
    expect(toPost("nonsense")).toBeNull();
  });
});
