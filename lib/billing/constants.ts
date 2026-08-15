export const CREDIT_COSTS = {
  message: 0.1,
  faqGeneration: 20,
  crawl: 50,
  resync: 50,
  pageIndexed: 0.025,
} as const;

export const PLAN_SLUGS = {
  freeTrial: "free_trial",
  starterByok: "starter_byok",
  growthByok: "growth_byok",
  starterManaged: "starter_managed",
  growthManaged: "growth_managed",
  agency: "agency",
} as const;

export const CREDIT_PACKS = [
  { credits: 500, priceInr: 19900, slug: "pack_500" },
  { credits: 2000, priceInr: 49900, slug: "pack_2000" },
  { credits: 5000, priceInr: 99900, slug: "pack_5000" },
] as const;

export function currentPeriod(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}
