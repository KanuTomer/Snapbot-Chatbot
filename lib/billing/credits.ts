import { CREDIT_COSTS } from "./constants";

export type CreditAction =
  | "message"
  | "faq_generation"
  | "crawl"
  | "resync"
  | "index_pages";

export function creditsForAction(
  action: CreditAction,
  quantity = 1
): number {
  switch (action) {
    case "message":
      return CREDIT_COSTS.message * quantity;
    case "faq_generation":
      return CREDIT_COSTS.faqGeneration * quantity;
    case "crawl":
      return CREDIT_COSTS.crawl * quantity;
    case "resync":
      return CREDIT_COSTS.resync * quantity;
    case "index_pages":
      return CREDIT_COSTS.pageIndexed * quantity;
    default:
      return 0;
  }
}

export function creditsForPages(pageCount: number): number {
  return creditsForAction("index_pages", pageCount);
}
