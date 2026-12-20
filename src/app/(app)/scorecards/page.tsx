import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { requestNow } from "@/lib/clock";
import { envStatus } from "@/lib/env";
import { SALES_GOAL, goalFor, weekOf, type Week } from "@/lib/scorecard-model";
import { getSetup, isSourceError, listChoices, loadScorecard, type ScorecardSetup } from "@/lib/scorecards";
import { getSettings } from "@/lib/settings";
import { HeroStats, Title } from "@/components/dashboard/ui";
import { SetupForm } from "@/components/scorecards/setup-form";
import { Alert, PageHeader, Skeleton, StatusDot, type Tone } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Scorecards" };

// A webinar with many registrations is read page by page.
export const maxDuration = 60;

const NAME = "Investor Agent webinar";

/** Scorecards, live from WebinarJam and Kajabi. /scorecards?setup chooses what the webinar's one follows. */
export default function ScorecardsPage(props: PageProps<"/scorecards">) {
  return (
    <>
      <PageHeader title="Scorecards" />
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-3xl" />}>
        <WebinarScorecard searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function WebinarScorecard({ searchParams }: { searchParams: PageProps<"/scorecards">["searchParams"] }) {
  await requireUser();
  const { webinarJam, kajabi } = envStatus();
  const missing = [...(webinarJam ? [] : ["WebinarJam"]), ...(kajabi ? [] : ["Kajabi"])];
  const connect = missing.length ? (
    <Alert>
      {NAME}: connect {missing.join(" and ")} under{" "}
      <Link href="/integrations" className="font-semibold underline underline-offset-4">
        Integrations
      </Link>
      .
    </Alert>
  ) : null;
  if (missing.length === 2) return connect;

  const setup = await getSetup();
  const chosen = setup.webinar !== null || setup.offers.length > 0;
  return (
    <div className="space-y-3">
      {connect}
      {!chosen || (await searchParams).setup !== undefined ? <Setup setup={setup} chosen={chosen} /> : <Scorecard setup={setup} />}
    </div>
  );
}

async function Setup({ setup, chosen }: { setup: ScorecardSetup; chosen: boolean }) {
  let choices;
  try {
    choices = await listChoices(setup);
  } catch (e) {
    if (isSourceError(e)) return <Alert tone="bad">{e.message}</Alert>;
    throw e;
  }
  return (
    <section className="animate-rise pt-4">
      <Title note={chosen ? <EditLink href="/scorecards">Back</EditLink> : null}>{NAME}</Title>
      <SetupForm webinars={choices.webinars} offers={choices.offers} webinarId={setup.webinar?.id ?? ""} offerIds={setup.offers.map((o) => o.id)} />
    </section>
  );
}

function EditLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2">
      {children}
    </Link>
  );
}

const count = (n: number | null) => (n === null ? "–" : n.toLocaleString("en-US"));
const rate = (w: Week) => (w.attended !== null && w.registered ? `${Math.round((w.attended / w.registered) * 100)}%` : "–");
const GOAL_TONE: Record<string, Tone> = { Met: "ok", Open: "neutral", Missed: "bad" };
const dayLabel = (day: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${day}T12:00:00Z`));

async function Scorecard({ setup }: { setup: ScorecardSetup }) {
  const { timezone } = await getSettings();
  const { today, weeks, problems } = await loadScorecard(setup, requestNow(), timezone);
  const thisWeek = weeks.find((w) => w.start === weekOf(today))!;

  return (
    <section className="space-y-3 pt-4">
      <Title note={<EditLink href="/scorecards?setup">Change</EditLink>}>{NAME}</Title>
      {problems.map((p) => (
        <Alert key={p} tone="bad">
          {p}
        </Alert>
      ))}
      <HeroStats
        title="This week"
        stats={[
          { label: "Registered", value: count(thisWeek.registered) },
          { label: "Attended", value: count(thisWeek.attended), note: thisWeek.attended === null ? null : rate(thisWeek) },
          { label: "Sales", value: count(thisWeek.sales), note: `Goal: ${SALES_GOAL.low} to ${SALES_GOAL.high}` },
        ]}
      />
      <div className="reveal overflow-x-auto rounded-3xl bg-wash p-2 sm:p-4">
        <table className="w-full min-w-[34rem] text-left text-[15px] tabular-nums">
          <thead className="text-sm text-muted">
            <tr>
              <th className="p-3 font-semibold">Week of</th>
              <th className="p-3 text-right font-semibold">Registered</th>
              <th className="p-3 text-right font-semibold">Attended</th>
              <th className="p-3 text-right font-semibold">Rate</th>
              <th className="p-3 text-right font-semibold">Sales</th>
              <th className="p-3 font-semibold">Goal</th>
            </tr>
          </thead>
          <tbody>
            {weeks.toReversed().map((w) => {
              const goal = goalFor(w, today);
              return (
                <tr key={w.start} className="border-t border-line">
                  <th scope="row" className="p-3 font-semibold">
                    {dayLabel(w.start)}
                  </th>
                  <td className="p-3 text-right">{count(w.registered)}</td>
                  <td className="p-3 text-right">{count(w.attended)}</td>
                  <td className="p-3 text-right">{rate(w)}</td>
                  <td className="p-3 text-right font-semibold">{count(w.sales)}</td>
                  <td className="p-3">
                    {goal ? (
                      <span className="flex items-center gap-2">
                        <StatusDot tone={GOAL_TONE[goal]} />
                        {goal}
                      </span>
                    ) : (
                      "–"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="px-3 text-sm text-muted">
        <summary className="w-fit cursor-pointer font-semibold text-ink">What counts</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Registered and attended: {setup.webinar ? `“${setup.webinar.name}”, by the week of the live session` : "no webinar chosen yet"}.</li>
          <li>Sales: {setup.offers.length ? `paid purchases of ${setup.offers.map((o) => `“${o.name}”`).join(", ")}. Free and fully refunded ones don't count` : "no offers chosen yet"}.</li>
        </ul>
      </details>
    </section>
  );
}
