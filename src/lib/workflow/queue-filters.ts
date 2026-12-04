// The review queue's filters, read from the URL. Shared by the queue page and its CSV export so
// the download always matches what's on screen.
import type { QueueFilters } from "@/lib/db/submissions";
import { STATUSES, type SubmissionStatus } from "@/lib/labels";
import { PRODUCTS, type Product, type Route } from "@/lib/prescreen/types";

export const OPEN_STATUSES: SubmissionStatus[] = ["submitted", "in_review"];
export const ROUTES: Route[] = ["fast_lane", "standard", "senior"];

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `status` is "open" (needs review), "all" or one status; anything unknown falls back to open. */
export function parseQueueFilters(sp: Search): { status: string; filters: QueueFilters } {
  const status = one(sp.status) ?? "open";
  const product = one(sp.product);
  const route = one(sp.route);
  const partner = one(sp.partner);
  return {
    status,
    filters: {
      statuses:
        status === "open"
          ? OPEN_STATUSES
          : status === "all"
            ? undefined
            : STATUSES.includes(status as SubmissionStatus)
              ? [status as SubmissionStatus]
              : OPEN_STATUSES,
      product: PRODUCTS.includes(product as Product) ? (product as Product) : undefined,
      route: ROUTES.includes(route as Route) ? (route as Route) : undefined,
      partnerId: partner && UUID.test(partner) ? partner : undefined,
    },
  };
}
