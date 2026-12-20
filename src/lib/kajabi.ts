import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { allPages } from "@/lib/pages";
import { sales, shiftDay } from "@/lib/scorecard-model";

/*
 * Kajabi, read-only, through its public API: the offers, and the sales of
 * chosen ones. The id and secret are exchanged for a short-lived token, sent in
 * a header. Who bought is never asked for or kept: the scorecard only counts.
 */

const API = "https://api.kajabi.com/v1";

export class KajabiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KajabiError";
  }
}

const link = z.object({ id: z.string() });
const tokenSchema = z.object({ access_token: z.string().min(1) });
const offerSchema = z.object({ id: z.string(), attributes: z.object({ title: z.string().nullish(), internal_title: z.string().nullish() }) });
const purchaseSchema = z.object({
  id: z.string(),
  attributes: z.object({ created_at: z.string(), replaced_purchase_id: z.union([z.string(), z.number()]).nullish() }),
  relationships: z.object({ offer: z.object({ data: link.nullable() }) }),
});
const transactionSchema = z.object({
  id: z.string(),
  attributes: z.object({ action: z.string(), amount_in_cents: z.number() }),
  relationships: z.object({ purchases: z.object({ data: z.array(link) }) }),
});

async function call<T>(path: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}/${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new KajabiError("Couldn't reach Kajabi. Try again in a moment.");
  }
  if (res.status === 403) throw new KajabiError("The Kajabi key can't read offers, purchases or transactions. Give it those three permissions in Kajabi.");
  if (res.status === 429) throw new KajabiError("Kajabi asked JodyOS to slow down. Try again in a minute.");
  if (res.status === 401 || (path === "oauth/token" && res.status === 400)) {
    throw new KajabiError("Kajabi didn't accept the key. Check KAJABI_CLIENT_ID and KAJABI_CLIENT_SECRET in Vercel.");
  }
  if (!res.ok) throw new KajabiError(`Kajabi answered HTTP ${res.status}.`);
  const parsed = schema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new KajabiError("Kajabi sent data in a shape JodyOS doesn't recognise.");
  return parsed.data;
}

async function accessToken(): Promise<string> {
  const { KAJABI_CLIENT_ID, KAJABI_CLIENT_SECRET } = env();
  if (!KAJABI_CLIENT_ID || !KAJABI_CLIENT_SECRET) throw new KajabiError("Kajabi isn't connected yet: see Integrations.");
  const body = new URLSearchParams({ client_id: KAJABI_CLIENT_ID, client_secret: KAJABI_CLIENT_SECRET, grant_type: "client_credentials" });
  return (await call("oauth/token", { method: "POST", body }, tokenSchema)).access_token;
}

function list<T extends { id: string }>(token: string, path: string, query: Record<string, string>, row: z.ZodType<T>): Promise<T[]> {
  const schema = z.object({ data: z.array(row), meta: z.object({ total_pages: z.number().optional() }).optional() });
  return allPages(
    async (page) => {
      const params = new URLSearchParams({ ...query, "page[number]": String(page), "page[size]": "100" });
      const { data, meta } = await call(`${path}?${params}`, { headers: { Authorization: `Bearer ${token}` } }, schema);
      return { rows: data, last: meta?.total_pages };
    },
    () => new KajabiError(`Kajabi has more ${path} than JodyOS can read at once.`),
  );
}

/** Every offer on every site, drafts included, by name. */
export async function listOffers(): Promise<{ id: string; name: string }[]> {
  const offers = await list(await accessToken(), "offers", { sort: "title" }, offerSchema);
  return offers.map(({ id, attributes: { title, internal_title } }) => ({
    id,
    name: title && internal_title && title !== internal_title ? `${title} (${internal_title})` : title || internal_title || `Offer ${id}`,
  }));
}

/** When each sale of these offers was made, from `since` (YYYY-MM-DD) on. */
export async function listSaleTimes(offerIds: string[], since: string): Promise<Date[]> {
  const token = await accessToken();
  // A day early: Kajabi doesn't say whose midnight a date means. The weeks drop what's too old.
  const from = shiftDay(since, -1);
  const [purchases, transactions] = await Promise.all([
    list(token, "purchases", { sort: "-created_at", "filter[created_at_gte]": from }, purchaseSchema),
    list(token, "transactions", { "filter[start_date]": from }, transactionSchema),
  ]);
  return sales(
    purchases.map((p) => ({
      id: p.id,
      offerId: p.relationships.offer.data?.id ?? null,
      createdAt: p.attributes.created_at,
      replaces: p.attributes.replaced_purchase_id ? String(p.attributes.replaced_purchase_id) : null,
    })),
    transactions.map((t) => ({ action: t.attributes.action, cents: t.attributes.amount_in_cents, purchaseIds: t.relationships.purchases.data.map((p) => p.id) })),
    new Set(offerIds),
  ).map((p) => new Date(p.createdAt));
}
