import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { allPages } from "@/lib/pages";
import { sessionDay, type Registration } from "@/lib/scorecard-model";

/*
 * WebinarJam, read-only: the account's webinars, and who registered for one
 * and came. The key travels in the form body, as its API asks, never in a URL
 * or an error message. Names, emails and phone numbers are dropped on arrival:
 * the scorecard only counts.
 */

const API = "https://api.webinarjam.com/webinarjam";

export class WebinarJamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebinarJamError";
  }
}

const id = z.union([z.string(), z.number()]).transform(String);
const webinarsSchema = z.object({ webinars: z.array(z.object({ webinar_id: id, name: z.string().nullish(), title: z.string().nullish() })) });
const registrantsSchema = z.object({
  registrants: z.object({
    last_page: z.number().optional(),
    data: z.array(z.object({ id, event: z.string().nullish(), schedule: z.string().nullish(), attended_live: z.string().nullish() })),
  }),
});

async function post<T>(path: string, fields: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
  const key = env().WEBINARJAM_API_KEY;
  if (!key) throw new WebinarJamError("WebinarJam isn't connected yet: see Integrations.");
  let res: Response;
  try {
    res = await fetch(`${API}/${path}`, {
      method: "POST",
      body: new URLSearchParams({ api_key: key, ...fields }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new WebinarJamError("Couldn't reach WebinarJam. Try again in a moment.");
  }
  if (res.status === 401 || res.status === 403) throw new WebinarJamError("WebinarJam didn't accept the key. Check WEBINARJAM_API_KEY in Vercel.");
  if (res.status === 429) throw new WebinarJamError("WebinarJam asked JodyOS to slow down. Try again in a minute.");
  if (!res.ok) throw new WebinarJamError(`WebinarJam answered HTTP ${res.status}.`);
  const parsed = schema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new WebinarJamError("WebinarJam sent data in a shape JodyOS doesn't recognise.");
  return parsed.data;
}

export async function listWebinars(): Promise<{ id: string; name: string }[]> {
  const { webinars } = await post("webinars", {}, webinarsSchema);
  return webinars.map((w) => ({ id: w.webinar_id, name: w.name || w.title || `Webinar ${w.webinar_id}` }));
}

/** Everyone who ever registered for a webinar, as counts need them: the session's day and whether they came. */
export async function listRegistrations(webinarId: string): Promise<Registration[]> {
  // shortcut: reads the whole list on every visit; keep a daily copy once a webinar has thousands of registrations.
  const rows = await allPages(
    async (page) => {
      const { registrants } = await post("registrants", { webinar_id: webinarId, page: String(page) }, registrantsSchema);
      return { rows: registrants.data, last: registrants.last_page };
    },
    () => new WebinarJamError("This webinar has more registrations than JodyOS can read at once."),
  );
  return rows.map((r) => ({ session: sessionDay(r.event ?? "") ?? sessionDay(r.schedule ?? ""), attended: r.attended_live?.toLowerCase() === "yes" }));
}
