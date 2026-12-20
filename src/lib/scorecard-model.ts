/*
 * The webinar scorecard's counting rules: which week a session falls in, what
 * counts as a sale, and the week-by-week table. Pure, so it can be tested.
 */

/** Weeks shown, this one included. */
export const WEEKS = 8;
/** How far ahead sessions with registrations are shown. */
const WEEKS_AHEAD = 4;
export const SALES_GOAL = { low: 1, high: 2 };

/** One registration: the calendar day of the session it's for (null when WebinarJam gave none). */
export type Registration = { session: string | null; attended: boolean };

/** null = not known: that service isn't connected or set, or the session hasn't happened yet. */
export type Week = { start: string; registered: number | null; attended: number | null; sales: number | null };

/** Days are "YYYY-MM-DD" throughout. */
export const shiftDay = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

/** The Monday of a day's week. */
export const weekOf = (day: string) => shiftDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/** The first day the scorecard covers. */
export const firstDay = (today: string) => shiftDay(weekOf(today), -7 * (WEEKS - 1));

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** WebinarJam's "Fri, 31 Oct 2025, 12:00 PM" → "2025-10-31", in the webinar's own time zone. */
export function sessionDay(text: string): string | null {
  const m = /\b(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})\b/.exec(text);
  const month = m ? MONTHS.indexOf(m[2]) + 1 : 0;
  return m && month ? `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
}

/**
 * This week, up to seven before it, and later weeks that already have
 * registrations; oldest first. Starts at the first week with anything in it,
 * so the weeks before the webinar existed don't read as missed.
 */
export function weeklyScorecard(today: string, registrations: Registration[] | null, saleDays: string[] | null): Week[] {
  const current = weekOf(today);
  const weeks = Array.from({ length: WEEKS + WEEKS_AHEAD }, (_, i) => shiftDay(firstDay(today), 7 * i))
    .map((start) => {
      const people = registrations?.filter((r) => r.session && weekOf(r.session) === start);
      const held = people?.some((r) => r.session! <= today);
      return {
        start,
        registered: people ? people.length : null,
        attended: people && held ? people.filter((r) => r.attended).length : null,
        sales: saleDays && start <= current ? saleDays.filter((d) => weekOf(d) === start).length : null,
      };
    })
    .filter((w) => w.start <= current || w.registered);
  return weeks.slice(weeks.findIndex((w) => w.start === current || w.registered || w.sales));
}

export type Goal = "Met" | "Open" | "Missed";

/** Against the low end of the goal; this week stays open until it has a sale. */
export function goalFor(week: Week, today: string): Goal | null {
  if (week.sales === null) return null;
  if (week.sales >= SALES_GOAL.low) return "Met";
  return week.start === weekOf(today) ? "Open" : "Missed";
}

export type Purchase = { id: string; offerId: string | null; createdAt: string; /** Set when a member changed plan. */ replaces: string | null };
export type Payment = { action: string; cents: number; purchaseIds: string[] };

/**
 * Kajabi lists free grants and 100%-off orders as purchases too, so a sale is a
 * new purchase of a chosen offer with money left on it after refunds. A plan
 * change is the same customer again, not a new sale.
 */
export function sales(purchases: Purchase[], payments: Payment[], offerIds: ReadonlySet<string>): Purchase[] {
  const paid = new Map<string, number>();
  for (const p of payments) {
    const cents = p.action === "refund" || p.action === "dispute" ? -Math.abs(p.cents) : p.cents;
    for (const id of p.purchaseIds) paid.set(id, (paid.get(id) ?? 0) + cents);
  }
  return purchases.filter((p) => p.offerId !== null && offerIds.has(p.offerId) && !p.replaces && (paid.get(p.id) ?? 0) > 0);
}
