import type { CreditAction } from "./credits";
import { creditsForAction } from "./credits";
import { UsageLimitError, isUsageLimitError } from "./errors";
import {
  countOwnedChatbots,
  countWebsitesForOrg,
  countWebsitesForUser,
  deductCredits,
  getBillingUserForOrg,
  getSubscription,
  getUsageForPeriod,
  getUsagePeriodForUser,
  incrementUsage,
  isMaintenanceMode,
  isSubscriptionActive,
  isUserSuspended,
  type UsageField,
} from "./usage";

export type UsageAction =
  | "create_chatbot"
  | "create_website"
  | "crawl"
  | "resync"
  | "send_message"
  | "generate_faq"
  | "index_pages"
  | "invite_member";

export { getBillingUserForOrg, isUsageLimitError };

const ENFORCEMENT_ENABLED =
  process.env.BILLING_ENFORCEMENT !== "false";

type AssertContext = {
  orgId?: string;
  pageCount?: number;
  quantity?: number;
};

export async function assertUsageAllowed(
  billingUserId: string,
  action: UsageAction,
  ctx: AssertContext = {}
): Promise<void> {
  if (!ENFORCEMENT_ENABLED) return;

  if (await isMaintenanceMode()) {
    throw new UsageLimitError(
      "MAINTENANCE",
      "The platform is temporarily under maintenance. Please try again later."
    );
  }

  if (await isUserSuspended(billingUserId)) {
    throw new UsageLimitError(
      "SUSPENDED",
      "Your account has been suspended. Contact support."
    );
  }

  const sub = await getSubscription(billingUserId);
  if (!sub || !isSubscriptionActive(sub)) {
    if (sub?.status === "trialing" && sub.trial_ends_at) {
      if (new Date(sub.trial_ends_at) <= new Date()) {
        throw new UsageLimitError(
          "TRIAL_EXPIRED",
          "Your free trial has expired. Upgrade to continue."
        );
      }
    }
    throw new UsageLimitError(
      "SUBSCRIPTION_INACTIVE",
      "No active subscription. Please upgrade your plan."
    );
  }

  const period = await getUsagePeriodForUser(billingUserId);
  const usage = await getUsageForPeriod(billingUserId, period);
  const plan = sub.plan;
  const qty = ctx.quantity ?? 1;

  switch (action) {
    case "create_chatbot": {
      const count = await countOwnedChatbots(billingUserId);
      if (count >= plan.max_chatbots) {
        throw new UsageLimitError(
          "CHATBOTS",
          `Chatbot limit reached (${plan.max_chatbots}). Upgrade to add more.`
        );
      }
      break;
    }
    case "create_website": {
      const count = ctx.orgId
        ? await countWebsitesForOrg(ctx.orgId)
        : await countWebsitesForUser(billingUserId);
      if (count >= plan.max_websites) {
        throw new UsageLimitError(
          "WEBSITES",
          `Website limit reached (${plan.max_websites}). Upgrade to add more.`
        );
      }
      break;
    }
    case "send_message": {
      const used = usage?.messages_used ?? 0;
      if (used + qty > plan.max_messages) {
        throw new UsageLimitError(
          "MESSAGES",
          `Monthly message limit reached (${plan.max_messages}).`
        );
      }
      assertCredits(sub.credits_remaining, creditsForAction("message", qty));
      break;
    }
    case "crawl":
    case "resync": {
      const limit =
        action === "crawl" ? plan.max_websites : plan.max_resyncs;
      const used =
        action === "crawl"
          ? (usage?.crawls_used ?? 0)
          : (usage?.resyncs_used ?? 0);
      if (used + qty > limit) {
        throw new UsageLimitError(
          action === "crawl" ? "CRAWLS" : "RESYNCS",
          `Monthly ${action} limit reached (${limit}).`
        );
      }
      assertCredits(
        sub.credits_remaining,
        creditsForAction(action === "crawl" ? "crawl" : "resync", qty)
      );
      break;
    }
    case "generate_faq": {
      const used = usage?.faq_generations_used ?? 0;
      if (used + qty > plan.max_faq_generations) {
        throw new UsageLimitError(
          "FAQ_GENERATIONS",
          `FAQ generation limit reached (${plan.max_faq_generations}).`
        );
      }
      assertCredits(sub.credits_remaining, creditsForAction("faq_generation", qty));
      break;
    }
    case "index_pages": {
      const pageCount = ctx.pageCount ?? qty;
      const used = usage?.pages_indexed ?? 0;
      if (used + pageCount > plan.max_pages) {
        throw new UsageLimitError(
          "PAGES",
          `Page indexing limit reached (${plan.max_pages}).`
        );
      }
      assertCredits(
        sub.credits_remaining,
        creditsForAction("index_pages", pageCount)
      );
      break;
    }
    case "invite_member": {
      if (!ctx.orgId) break;
      const { countOrgTeamSlots } = await import("@/lib/team/count");
      const count = await countOrgTeamSlots(ctx.orgId);
      if (count >= plan.max_team_members) {
        throw new UsageLimitError(
          "TEAM_MEMBERS",
          `Team member limit reached (${plan.max_team_members}). Upgrade to invite more.`
        );
      }
      break;
    }
  }

  if (
    plan.allow_custom_api &&
    !plan.allow_managed_api &&
    action !== "create_chatbot"
  ) {
    // BYOK-only plans need user keys — checked at provider resolution
  }
}

function assertCredits(remaining: number, cost: number) {
  if (Number(remaining) < cost) {
    throw new UsageLimitError(
      "CREDITS",
      "Insufficient credits. Purchase a credit pack or upgrade your plan."
    );
  }
}

const ACTION_TO_CREDIT: Partial<Record<UsageAction, CreditAction>> = {
  send_message: "message",
  crawl: "crawl",
  resync: "resync",
  generate_faq: "faq_generation",
  index_pages: "index_pages",
};

const ACTION_TO_USAGE: Partial<Record<UsageAction, UsageField>> = {
  send_message: "messages_used",
  crawl: "crawls_used",
  resync: "resyncs_used",
  generate_faq: "faq_generations_used",
  index_pages: "pages_indexed",
};

export async function recordUsageAndCredits(
  billingUserId: string,
  action: UsageAction,
  ctx: AssertContext & { orgId?: string } = {}
): Promise<void> {
  const qty = ctx.quantity ?? 1;
  const creditAction = ACTION_TO_CREDIT[action];
  const usageField = ACTION_TO_USAGE[action];

  const period = await getUsagePeriodForUser(billingUserId);

  if (usageField) {
    const amount =
      action === "index_pages" ? (ctx.pageCount ?? qty) : qty;
    await incrementUsage(billingUserId, usageField, amount, period);
  }

  if (creditAction) {
    const pageCount =
      action === "index_pages" ? (ctx.pageCount ?? qty) : qty;
    const cost = creditsForAction(creditAction, pageCount);
    if (cost > 0) {
      await deductCredits(billingUserId, cost, action, {
        orgId: ctx.orgId,
      });
    }
  }
}

export function usageLimitResponse(error: UsageLimitError) {
  return Response.json(error.toJSON(), { status: error.status });
}
