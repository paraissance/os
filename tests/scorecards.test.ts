import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { allPages } from "@/lib/pages";
import { goalFor, sales, sessionDay, weekOf, weeklyScorecard, type Payment, type Purchase } from "@/lib/scorecard-model";
import { getSetup, listChoices, loadScorecard, saveSetup } from "@/lib/scorecards";
import { users } from "@/lib/db/schema";
import { useTestDatabase } from "./helpers/db";

// Everything here is made up: no real webinar, offer, person or amount.
const KEY = "example-webinarjam-key";
const SECRET = "example-kajabi-secret";

describe("weeks", () => {
  it("start on Monday, across a year's end", () => {
    expect(weekOf("2026-10-19")).toBe("2026-10-19");
    expect(weekOf("2026-10-25")).toBe("2026-10-19");
    expect(weekOf("2027-01-01")).toBe("2026-12-28");
  });

  it("reads WebinarJam's session dates", () => {
    expect(sessionDay("Fri, 31 Oct 2025, 12:00 PM")).toBe("2025-10-31");
    expect(sessionDay("Tue, 3 Nov 2026, 9:00 AM")).toBe("2026-11-03");
    expect(sessionDay("Every Tuesday, 9:00 AM")).toBeNull();
    expect(sessionDay("")).toBeNull();
  });

  it("starts at the first week with anything, counts people in their session's week, and leaves what isn't known empty", () => {
    const weeks = weeklyScorecard(
      "2026-10-21",
      [
        { session: "2026-10-14", attended: true },
        { session: "2026-10-14", attended: false },
        { session: "2026-10-22", attended: false }, // tomorrow
        { session: "2026-10-29", attended: false }, // next week
        { session: null, attended: true },
      ],
      ["2026-10-15", "2026-10-18", "2026-10-20", "2026-01-01"],
    );
    expect(weeks).toEqual([
      { start: "2026-10-12", registered: 2, attended: 1, sales: 2 },
      { start: "2026-10-19", registered: 1, attended: null, sales: 1 },
      { start: "2026-10-26", registered: 1, attended: null, sales: null },
    ]);
    expect(weeklyScorecard("2026-10-21", null, [])).toEqual([{ start: "2026-10-19", registered: null, attended: null, sales: 0 }]);
    // The oldest of the eight weeks, and the quiet ones after it.
    expect(weeklyScorecard("2026-10-21", null, ["2026-08-31", "2026-08-30"]).map((w) => w.sales)).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("meets the goal at one sale, and keeps this week open until then", () => {
    const week = (start: string, n: number | null) => ({ start, registered: null, attended: null, sales: n });
    expect(goalFor(week("2026-10-19", 0), "2026-10-21")).toBe("Open");
    expect(goalFor(week("2026-10-19", 1), "2026-10-21")).toBe("Met");
    expect(goalFor(week("2026-10-12", 0), "2026-10-21")).toBe("Missed");
    expect(goalFor(week("2026-10-12", null), "2026-10-21")).toBeNull();
  });
});

describe("what counts as a sale", () => {
  const purchase = (id: string, over: Partial<Purchase> = {}): Purchase => ({ id, offerId: "o1", createdAt: "2026-10-20T10:00:00Z", replaces: null, ...over });
  const pay = (action: string, cents: number, ...purchaseIds: string[]): Payment => ({ action, cents, purchaseIds });

  it("needs money that stayed: not a grant, a full refund, another offer or a plan change", () => {
    const found = sales(
      [purchase("paid"), purchase("granted"), purchase("refunded"), purchase("partly"), purchase("other", { offerId: "o2" }), purchase("upgrade", { replaces: "paid" })],
      [
        pay("charge", 50000, "paid"),
        pay("charge", 50000, "refunded"),
        pay("refund", -50000, "refunded"),
        pay("subscribe", 50000, "partly"),
        pay("refund", 10000, "partly"), // a refund takes off, whichever sign it comes with
        pay("charge", 50000, "other"),
        pay("charge", 50000, "upgrade"),
      ],
      new Set(["o1"]),
    );
    expect(found.map((p) => p.id)).toEqual(["paid", "partly"]);
  });
});

describe("paged lists", () => {
  const tooMany = () => new Error("too many");
  it("stop at the named last page, or at a page with nothing new", async () => {
    const load = vi.fn(async (page: number) => ({ rows: [{ id: String(page) }], last: 2 }));
    expect(await allPages(load, tooMany)).toHaveLength(2);
    expect(load).toHaveBeenCalledTimes(2);
    // A service that ignores the page number sends the same rows again.
    expect(await allPages(async () => ({ rows: [{ id: "a" }, { id: "b" }] }), tooMany)).toHaveLength(2);
  });
  it("fail rather than come up short", async () => {
    await expect(allPages(async (page) => ({ rows: [{ id: String(page) }] }), tooMany, 3)).rejects.toThrow("too many");
  });
});

describe("the scorecard (database, pretend WebinarJam and Kajabi)", () => {
  let ctx: Awaited<ReturnType<typeof useTestDatabase>>;
  beforeAll(async () => {
    process.env.WEBINARJAM_API_KEY = KEY;
    process.env.KAJABI_CLIENT_ID = "example-id";
    process.env.KAJABI_CLIENT_SECRET = SECRET;
    ctx = await useTestDatabase();
  });
  afterAll(() => ctx.close());
  afterEach(() => vi.unstubAllGlobals());

  const registrant = (id: number, event: string, came: string) => ({ id, event, schedule: event, attended_live: came, email: "someone@example.com" });
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  /** `over` answers an address before the pretend services do. */
  function pretend(over: (url: string) => Response | null = () => null) {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      const { pathname, searchParams } = new URL(url);
      const page = Number(searchParams.get("page[number]") ?? new URLSearchParams(String(init?.body ?? "")).get("page") ?? 1);
      const answer = over(url);
      if (answer) return answer;
      if (pathname === "/webinarjam/webinars") return ok({ status: "success", webinars: [{ webinar_id: 7, name: "Example webinar", title: "" }] });
      if (pathname === "/webinarjam/registrants") {
        const people = [registrant(1, "Wed, 14 Oct 2026, 12:00 PM", "Yes"), registrant(2, "Wed, 14 Oct 2026, 12:00 PM", "No"), registrant(3, "", "No")];
        return ok({ status: "success", registrants: { current_page: page, data: page === 1 ? people.slice(0, 2) : page === 2 ? people.slice(2) : [] } });
      }
      if (pathname === "/v1/oauth/token") return ok({ access_token: "example-token", token_type: "Bearer", expires_in: 3600 });
      if (pathname === "/v1/offers") return ok({ data: [{ id: "o1", attributes: { title: "Example program", internal_title: "Autumn" } }] });
      if (pathname === "/v1/purchases") {
        // 06:30 on the 19th in London is still Sunday the 18th in Los Angeles.
        const rows = ["p1", "p2"].map((id) => ({ id, attributes: { created_at: "2026-10-19T05:30:00.000Z" }, relationships: { offer: { data: { id: "o1", type: "offers" } } } }));
        return ok({ data: [rows[page - 1]], meta: { total_pages: 2 } });
      }
      if (pathname === "/v1/transactions") {
        return ok({ data: [{ id: "t1", attributes: { action: "charge", amount_in_cents: 9900 }, relationships: { purchases: { data: [{ id: "p1", type: "purchases" }] } } }], meta: { total_pages: 1 } });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  const now = new Date("2026-10-21T18:00:00Z");
  const setup = { webinar: { id: "7", name: "Example webinar" }, offers: [{ id: "o1", name: "Example program" }] };

  it("remembers what it follows, and keeps offering a choice that has left the list", async () => {
    const [user] = await ctx.db.insert(users).values({ email: "a@example.com", name: "A", passwordHash: "x" }).returning({ id: users.id });
    expect(await getSetup()).toEqual({ webinar: null, offers: [] });
    await saveSetup({ webinar: null, offers: [{ id: "old", name: "Archived program" }] }, user.id);
    await saveSetup({ ...(await getSetup()), webinar: setup.webinar }, user.id);
    pretend();
    expect(await listChoices(await getSetup())).toEqual({
      webinars: [{ id: "7", name: "Example webinar" }],
      offers: [
        { id: "o1", name: "Example program (Autumn)" },
        { id: "old", name: "Archived program" },
      ],
    });
  });

  it("reads every page, counts a paid sale on the owner's day, and sends the keys only where they belong", async () => {
    const fetch = pretend();
    const { weeks, problems } = await loadScorecard(setup, now, "America/Los_Angeles");
    expect(weeks.at(-2)).toEqual({ start: "2026-10-12", registered: 2, attended: 1, sales: 1 });
    expect(weeks.at(-1)).toEqual({ start: "2026-10-19", registered: 0, attended: null, sales: 0 });
    expect(problems).toEqual(["1 registration came without a session date, so no week counts it."]);
    for (const [url] of fetch.mock.calls) {
      expect(url).not.toContain(KEY);
      expect(url).not.toContain(SECRET);
    }
    const purchases = fetch.mock.calls.find(([url]) => url.includes("/purchases?"))!;
    expect(new URL(purchases[0]).searchParams.get("filter[created_at_gte]")).toBe("2026-08-30");
    expect(purchases[1]?.headers).toEqual({ Authorization: "Bearer example-token" });
  });

  it("keeps one service's numbers when the other fails, saying what to fix without the key", async () => {
    pretend((url) => (url.includes("webinarjam") ? new Response(JSON.stringify({ error: KEY }), { status: 401 }) : null));
    const { weeks, problems } = await loadScorecard(setup, now, "UTC");
    expect(weeks.at(-1)).toEqual({ start: "2026-10-19", registered: null, attended: null, sales: 1 });
    expect(problems).toEqual(["WebinarJam didn't accept the key. Check WEBINARJAM_API_KEY in Vercel."]);

    pretend((url) => (url.endsWith("/oauth/token") ? new Response("{}", { status: 400 }) : null));
    expect((await loadScorecard(setup, now, "UTC")).problems[0]).toContain("KAJABI_CLIENT_SECRET");
    pretend((url) => (url.includes("/transactions") ? new Response("{}", { status: 403 }) : null));
    expect((await loadScorecard(setup, now, "UTC")).problems[0]).toContain("permissions");
    pretend((url) => (url.includes("/purchases") ? ok({ data: [{ id: "p1" }] }) : null));
    expect((await loadScorecard(setup, now, "UTC")).problems[0]).toContain("shape");
  });
});
