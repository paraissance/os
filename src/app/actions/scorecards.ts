"use server";

import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { requireUser } from "@/lib/auth/current-user";
import { getSetup, isSourceError, listChoices, saveSetup } from "@/lib/scorecards";
import type { FormState } from "./form-state";

/** Saves which webinar and offers the scorecard follows. Checked against WebinarJam and Kajabi, never taken from the form. */
export async function saveScorecardAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  let choices;
  try {
    choices = await listChoices(await getSetup());
  } catch (e) {
    if (isSourceError(e)) return { error: e.message };
    throw e;
  }
  const webinarId = formData.get("webinar");
  const offerIds = new Set(formData.getAll("offer"));
  const webinar = choices.webinars.find((w) => w.id === webinarId) ?? null;
  const offers = choices.offers.filter((o) => offerIds.has(o.id));
  if (!webinar && !offers.length) return { error: "Choose the webinar, or tick at least one offer." };

  await saveSetup({ webinar, offers }, user.id);
  await logActivity({
    action: "scorecards.setup_saved",
    status: "success",
    userId: user.id,
    result: `Investor Agent webinar: ${webinar?.name ?? "no webinar"}, ${offers.length} offer${offers.length === 1 ? "" : "s"}`,
  });
  redirect("/scorecards");
}
