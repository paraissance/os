import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { envStatus } from "@/lib/env";
import { dayKey } from "@/lib/format";
import { KajabiError, listOffers, listSaleTimes } from "@/lib/kajabi";
import { firstDay, weeklyScorecard } from "@/lib/scorecard-model";
import { WebinarJamError, listRegistrations, listWebinars } from "@/lib/webinarjam";

/*
 * The Investor Agent webinar scorecard: which webinar and offers it follows
 * (chosen on the page, kept in `settings`) and its numbers, read live from
 * WebinarJam and Kajabi. Nothing about a person is stored.
 */

const KEY = "scorecard.investor_agent";
const named = z.object({ id: z.string(), name: z.string() });
const setupSchema = z.object({ webinar: named.nullable(), offers: z.array(named) });
export type ScorecardSetup = z.infer<typeof setupSchema>;

/** A message safe to show: either service saying why it couldn't answer. */
export const isSourceError = (e: unknown): e is Error => e instanceof WebinarJamError || e instanceof KajabiError;

export async function getSetup(): Promise<ScorecardSetup> {
  const db = await getDb();
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1);
  return setupSchema.safeParse(row?.value).data ?? { webinar: null, offers: [] };
}

export async function saveSetup(value: ScorecardSetup, userId: string) {
  const db = await getDb();
  const set = { value, updatedBy: userId, updatedAt: new Date() };
  await db.insert(settings).values({ key: KEY, ...set }).onConflictDoUpdate({ target: settings.key, set });
}

/** What can be chosen: the live lists, plus anything chosen before that has since left them (an archived offer still has sales). */
export async function listChoices(setup: ScorecardSetup): Promise<{ webinars: { id: string; name: string }[]; offers: { id: string; name: string }[] }> {
  const env = envStatus();
  const [webinars, offers] = await Promise.all([env.webinarJam ? listWebinars() : [], env.kajabi ? listOffers() : []]);
  const keep = (live: { id: string; name: string }[], chosen: { id: string; name: string }[]) => [
    ...live,
    ...chosen.filter((c) => !live.some((l) => l.id === c.id)),
  ];
  return { webinars: keep(webinars, setup.webinar ? [setup.webinar] : []), offers: keep(offers, setup.offers) };
}

/** The weeks, and a line for each thing that's missing from them. One service failing leaves the other's numbers standing. */
export async function loadScorecard(setup: ScorecardSetup, now: Date, timeZone: string) {
  const today = dayKey(now, timeZone);
  const problems: string[] = [];
  const attempt = async <T>(load: Promise<T>): Promise<T | null> => {
    try {
      return await load;
    } catch (e) {
      if (!isSourceError(e)) throw e;
      problems.push(e.message);
      return null;
    }
  };
  const [registrations, saleTimes] = await Promise.all([
    setup.webinar ? attempt(listRegistrations(setup.webinar.id)) : null,
    setup.offers.length ? attempt(listSaleTimes(setup.offers.map((o) => o.id), firstDay(today))) : null,
  ]);
  const undated = registrations?.filter((r) => !r.session).length ?? 0;
  if (undated) problems.push(`${undated} registration${undated === 1 ? "" : "s"} came without a session date, so no week counts ${undated === 1 ? "it" : "them"}.`);
  return { today, weeks: weeklyScorecard(today, registrations, saleTimes?.map((t) => dayKey(t, timeZone)) ?? null), problems };
}
