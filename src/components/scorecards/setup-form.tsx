"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { saveScorecardAction } from "@/app/actions/scorecards";
import { Alert, Button, Field, Select } from "@/components/ui/primitives";

type Choice = { id: string; name: string };

/** Pick the webinar and tick the offers that count as a sale. A service that isn't connected has nothing to pick, so its part is left out. */
export function SetupForm({ webinars, offers, webinarId, offerIds }: { webinars: Choice[]; offers: Choice[]; webinarId: string; offerIds: string[] }) {
  const [state, run, pending] = useActionState(saveScorecardAction, undefined);
  // onSubmit rather than <form action>, which would put the fields back after an error.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  };
  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {state?.error ? <Alert tone="bad">{state.error}</Alert> : null}
      {webinars.length ? (
        <div className="max-w-xl">
          <Field label="Webinar" htmlFor="scorecard-webinar">
            <Select id="scorecard-webinar" name="webinar" defaultValue={webinarId}>
              <option value="">None yet</option>
              {webinars.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      ) : null}
      {offers.length ? (
        <fieldset className="rounded-3xl bg-wash p-5">
          <legend className="sr-only">Offers that count as a sale</legend>
          <p aria-hidden="true" className="mb-2 text-sm font-extrabold">
            Offers that count as a sale
          </p>
          <ul className="max-h-96 overflow-y-auto @5xl:columns-2">
            {offers.map((o) => (
              <li key={o.id} className="break-inside-avoid">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl px-2 py-1.5 text-[15px] font-semibold transition-colors hover:bg-paper">
                  <input type="checkbox" name="offer" value={o.id} defaultChecked={offerIds.includes(o.id)} className="mt-1 size-4 shrink-0 accent-ink" />
                  <span className="min-w-0 break-words">{o.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
