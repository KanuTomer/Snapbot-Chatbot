import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createClient } from "@supabase/supabase-js";

const APPROVED_ORIGIN = "https://synthetic.example.test";
const STORAGE_BUCKET = "kb-uploads";

function loadLocalEnv() {
  const source = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function dataOrThrow(result, label) {
  if (result.error) {
    throw new Error(`${label}: ${result.error.code ?? "error"} ${result.error.message}`);
  }
  return result.data;
}

function makePostprocess(requestId, organizationId) {
  const response = {
    answer: "Synthetic reservation verification response.",
    citations: [],
    available: true,
    language: "en",
    kind: "answer",
  };
  return {
    version: 1,
    requestId,
    organizationId,
    question: "Synthetic reservation verification question",
    response,
    chunks: [],
    history: { source: "api" },
    resultPayload: response,
  };
}

function dashboardPrepare(admin, requestId, organizationId, ownerId) {
  return admin.rpc("prepare_dashboard_chat", {
    p_request_id: requestId,
    p_organization_id: organizationId,
    p_authenticated_user_id: ownerId,
    p_reservation_ttl_seconds: 300,
  });
}

async function run() {
  loadLocalEnv();
  const url = required("NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
    || required("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const serviceKey = process.env.SUPABASE_SECRET_KEY?.trim()
    || required("SUPABASE_SERVICE_ROLE_KEY");
  const expectedProjectRef = required("SNAPBOT_SECURE_CHAT_EXPECTED_PROJECT_REF");
  assert(
    new URL(url).hostname.startsWith(`${expectedProjectRef}.`),
    "Refusing to run outside the explicitly configured development project"
  );

  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, serviceKey, options);
  const anon = createClient(url, anonKey, options);
  let ownerId = null;
  let attackerId = null;
  const organizationId = randomUUID();
  const foreignOrganizationId = randomUUID();
  const subscriptionId = randomUUID();
  const widgetKey = `wk_integration_${randomUUID().replaceAll("-", "")}`;
  const testEmail = `snapbot-secure-chat-${randomUUID()}@example.test`;
  const testPassword = `T9!${randomUUID()}`;
  const attackerEmail = `snapbot-org-attacker-${randomUUID()}@example.test`;
  const attackerPassword = `T9!${randomUUID()}`;
  const touchedRequestIds = [];
  let testUserCreated = false;
  let attackerUserCreated = false;
  let testOrganizationCreated = false;
  let foreignOrganizationCreated = false;
  let sentinelPath = null;
  let rpcCreatedOrganizationId = null;
  const passed = [];

  try {
    const incompleteCount = await admin
      .from("chat_request_results")
      .select("request_id", { count: "exact", head: true })
      .is("postprocess_completed_at", null);
    dataOrThrow(incompleteCount, "check queue baseline");
    assert(incompleteCount.count === 0, "Queue is not empty; drain it before this isolated test");

    const managedPlans = dataOrThrow(
      await admin
        .from("plans")
        .select("id,max_messages,max_chatbots")
        .eq("active", true)
        .eq("allow_managed_api", true)
        .gte("max_messages", 100)
        .order("max_messages", { ascending: false }),
      "load managed plan"
    );
    assert(managedPlans.length > 0, "No active managed plan can support the concurrency test");
    const singleChatbotPlan = dataOrThrow(
      await admin
        .from("plans")
        .select("id")
        .eq("active", true)
        .eq("max_chatbots", 1)
        .limit(1)
        .maybeSingle(),
      "load single-chatbot plan"
    );
    assert(singleChatbotPlan, "No active single-chatbot plan can verify the atomic quota");
    const provider = dataOrThrow(
      await admin
        .from("provider_configs")
        .select("id")
        .eq("provider", "gemini")
        .eq("active", true)
        .eq("validation_status", "valid")
        .maybeSingle(),
      "check Gemini provider"
    );
    assert(provider, "A validated Gemini provider key is required");

    const createdUser = dataOrThrow(
      await admin.auth.admin.createUser({
        email: testEmail,
        password: testPassword,
        email_confirm: true,
        user_metadata: { full_name: "SnapBot Secure Chat Integration" },
      }),
      "create disposable synthetic user"
    );
    ownerId = createdUser.user.id;
    testUserCreated = true;
    const createdAttacker = dataOrThrow(
      await admin.auth.admin.createUser({
        email: attackerEmail,
        password: attackerPassword,
        email_confirm: true,
        user_metadata: { full_name: "SnapBot Organization Mutation Attacker" },
      }),
      "create disposable attacker user"
    );
    attackerId = createdAttacker.user.id;
    attackerUserCreated = true;
    dataOrThrow(
      await admin.from("organizations").insert({
        id: organizationId,
        name: "SnapBot Secure Chat Integration",
        slug: `secure-chat-integration-${organizationId}`,
        widget_key: widgetKey,
      }),
      "create disposable synthetic organization"
    );
    testOrganizationCreated = true;
    dataOrThrow(
      await admin.from("organizations").insert({
        id: foreignOrganizationId,
        name: "SnapBot Unauthorized Join Sentinel",
        slug: `secure-chat-foreign-${foreignOrganizationId}`,
        widget_key: `wk_foreign_${randomUUID().replaceAll("-", "")}`,
      }),
      "create foreign organization sentinel"
    );
    foreignOrganizationCreated = true;
    dataOrThrow(
      await admin.from("organization_members").insert({
        organization_id: organizationId,
        user_id: ownerId,
        role: "owner",
      }),
      "create disposable synthetic membership"
    );
    dataOrThrow(
      await admin.from("organization_members").insert({
        organization_id: organizationId,
        user_id: attackerId,
        role: "admin",
      }),
      "create disposable admin membership"
    );
    dataOrThrow(
      await admin.from("subscriptions").insert({
        id: subscriptionId,
        user_id: ownerId,
        plan_id: managedPlans[0].id,
        status: "active",
        starts_at: new Date(Date.now() - 60_000).toISOString(),
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        billing_period_start: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString(),
        credits_remaining: 1,
      }),
      "create disposable one-credit subscription"
    );
    dataOrThrow(
      await admin.from("widget_settings").insert({
        organization_id: organizationId,
        approved_origins: [APPROVED_ORIGIN],
        chat_model: "gemini-3.5-flash-lite",
      }),
      "create disposable widget settings"
    );

    const forbiddenPrepare = await anon.rpc("prepare_dashboard_chat", {
      p_request_id: randomUUID(),
      p_organization_id: organizationId,
      p_authenticated_user_id: ownerId,
      p_reservation_ttl_seconds: 300,
    });
    assert(forbiddenPrepare.error, "Anon unexpectedly executed prepare_dashboard_chat");
    const forbiddenRead = await anon
      .from("chat_request_reservations")
      .select("request_id")
      .limit(1);
    assert(forbiddenRead.error, "Anon unexpectedly read chat reservations");
    passed.push("anonymous reservation RPC/table access denied");

    const commonWidgetArgs = {
      p_organization_id: organizationId,
      p_widget_key: widgetKey,
      p_widget_key_version: 1,
      p_visitor_id: null,
      p_session_id: null,
      p_ip_hash: "integration-ip-hash-00000000000000000000000000000000",
      p_session_hash: "integration-session-hash-0000000000000000000000000000",
      p_org_limit: 1000,
      p_ip_limit: 1000,
      p_session_limit: 1000,
    };
    const blockedOrigin = dataOrThrow(
      await admin.rpc("prepare_widget_chat", {
        ...commonWidgetArgs,
        p_request_id: randomUUID(),
        p_origin: "https://blocked.example.test",
      }),
      "verify blocked origin"
    );
    assert(blockedOrigin.reason === "origin_not_allowed", "Disallowed origin was not blocked");
    const invalidSession = dataOrThrow(
      await admin.rpc("prepare_widget_chat", {
        ...commonWidgetArgs,
        p_request_id: randomUUID(),
        p_origin: APPROVED_ORIGIN,
        p_visitor_id: randomUUID(),
        p_session_id: randomUUID(),
      }),
      "verify visitor/session binding"
    );
    assert(invalidSession.reason === "invalid_session", "Forged visitor/session IDs were accepted");
    passed.push("origin and visitor/session checks enforced in the preparation RPC");

    const raceIds = Array.from({ length: 50 }, () => randomUUID());
    touchedRequestIds.push(...raceIds);
    const raceResults = await Promise.all(
      raceIds.map((requestId) => dashboardPrepare(admin, requestId, organizationId, ownerId))
    );
    const prepared = raceResults.map((result, index) => ({
      requestId: raceIds[index],
      data: dataOrThrow(result, `concurrent prepare ${index + 1}`),
    }));
    const winners = prepared.filter((item) => item.data?.allowed === true);
    assert(winners.length === 1, `Expected one reservation, received ${winners.length}`);
    assert(
      prepared
        .filter((item) => item.data?.allowed !== true)
        .every((item) => item.data?.reason === "credits"),
      "A losing request failed for an unexpected reason"
    );
    const winnerId = winners[0].requestId;
    const retryPrepare = dataOrThrow(
      await dashboardPrepare(admin, winnerId, organizationId, ownerId),
      "idempotent prepare"
    );
    assert(
      retryPrepare.allowed === true && retryPrepare.reservationStatus === "existing",
      "Prepare retry created a second reservation"
    );
    const heldSubscription = dataOrThrow(
      await admin.from("subscriptions").select("credits_remaining").eq("id", subscriptionId).single(),
      "verify credit hold"
    );
    assert(Number(heldSubscription.credits_remaining) === 0, "Reservation did not hold exactly one credit");

    const completions = await Promise.all(
      Array.from({ length: 10 }, () =>
        admin.rpc("complete_chat_request", {
          p_request_id: winnerId,
          p_state: {},
          p_postprocess: makePostprocess(winnerId, organizationId),
        })
      )
    );
    const completionData = completions.map((result, index) =>
      dataOrThrow(result, `concurrent completion ${index + 1}`)
    );
    assert(completionData.every((item) => item.completed === true), "A completion retry failed");
    assert(
      completionData.filter((item) => item.idempotent === false).length === 1,
      "Completion was not exactly-once"
    );
    const usageEvents = dataOrThrow(
      await admin.from("chat_usage_events").select("request_id").in("request_id", raceIds),
      "verify usage events"
    );
    assert(usageEvents.length === 1 && usageEvents[0].request_id === winnerId, "Usage was not charged once");
    const usage = dataOrThrow(
      await admin
        .from("usage_tracking")
        .select("messages_used,credits_used")
        .eq("user_id", ownerId)
        .single(),
      "verify usage totals"
    );
    assert(Number(usage.messages_used) === 1 && Number(usage.credits_used) === 1, "Settled usage totals are incorrect");
    passed.push("one credit plus 50 concurrent requests produced one reservation and one charge");

    const resultRow = dataOrThrow(
      await admin
        .from("chat_request_results")
        .select("queue_message_id")
        .eq("request_id", winnerId)
        .single(),
      "load queue message"
    );
    const claimed = dataOrThrow(
      await admin.rpc("claim_chat_postprocess", { p_visibility_timeout_seconds: 30 }),
      "claim post-processing message"
    );
    assert(claimed?.requestId === winnerId, "Queue returned the wrong synthetic request");
    const stageFirst = dataOrThrow(
      await admin.rpc("mark_chat_postprocess_stage", {
        p_request_id: winnerId,
        p_stage: "history",
        p_success: true,
        p_error_class: null,
      }),
      "mark queue stage"
    );
    const stageRetry = dataOrThrow(
      await admin.rpc("mark_chat_postprocess_stage", {
        p_request_id: winnerId,
        p_stage: "history",
        p_success: true,
        p_error_class: null,
      }),
      "retry queue stage"
    );
    assert(stageFirst.updated && stageRetry.idempotent, "Queue stage was not idempotent");
    const failed = dataOrThrow(
      await admin.rpc("fail_chat_postprocess", {
        p_msg_id: resultRow.queue_message_id,
        p_error_class: "forced_integration_retry",
        p_retry_delay_seconds: 1,
      }),
      "schedule queue retry"
    );
    assert(failed.failed, "Queue retry was not scheduled");
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 1200));
    const reclaimed = dataOrThrow(
      await admin.rpc("claim_chat_postprocess", { p_visibility_timeout_seconds: 30 }),
      "reclaim post-processing message"
    );
    assert(reclaimed?.requestId === winnerId && reclaimed.attempts === 1, "Queue retry was not observable");
    const acked = dataOrThrow(
      await admin.rpc("ack_chat_postprocess", { p_msg_id: resultRow.queue_message_id }),
      "ack queue message"
    );
    const ackRetry = dataOrThrow(
      await admin.rpc("ack_chat_postprocess", { p_msg_id: resultRow.queue_message_id }),
      "retry queue ack"
    );
    assert(acked.acked && ackRetry.idempotent, "Queue acknowledgement was not idempotent");
    passed.push("durable queue claim, retry, stage idempotency, and acknowledgement passed");

    dataOrThrow(
      await admin.from("subscriptions").update({ credits_remaining: 1 }).eq("id", subscriptionId),
      "arm provider-failure release"
    );
    const releaseId = randomUUID();
    touchedRequestIds.push(releaseId);
    const releasePrepared = dataOrThrow(
      await dashboardPrepare(admin, releaseId, organizationId, ownerId),
      "prepare release test"
    );
    assert(releasePrepared.allowed, "Release test could not reserve a credit");
    const releaseFirst = dataOrThrow(
      await admin.rpc("release_chat_request", { p_request_id: releaseId, p_reason: "provider_failure" }),
      "release reservation"
    );
    const releaseRetry = dataOrThrow(
      await admin.rpc("release_chat_request", { p_request_id: releaseId, p_reason: "provider_failure" }),
      "retry reservation release"
    );
    assert(releaseFirst.released && releaseRetry.idempotent, "Release was not idempotent");
    const releasedSubscription = dataOrThrow(
      await admin.from("subscriptions").select("credits_remaining").eq("id", subscriptionId).single(),
      "verify released credit"
    );
    const releasedUsage = dataOrThrow(
      await admin.from("chat_usage_events").select("request_id").eq("request_id", releaseId),
      "verify no release charge"
    );
    assert(Number(releasedSubscription.credits_remaining) === 1, "Released credit was not refunded");
    assert(releasedUsage.length === 0, "Provider failure created a usage charge");
    passed.push("provider failure release refunded the hold and created no usage event");

    dataOrThrow(
      await admin.from("subscriptions").update({ plan_id: singleChatbotPlan.id }).eq("id", subscriptionId),
      "set single-chatbot quota"
    );
    const quotaBlocked = dataOrThrow(
      await admin.rpc("create_organization_for_user", {
        p_authenticated_user_id: ownerId,
        p_org_name: "Quota blocked organization",
        p_base_slug: `quota-blocked-${randomUUID()}`,
      }),
      "verify atomic chatbot quota"
    );
    assert(
      quotaBlocked?.created === false && quotaBlocked?.reason === "chatbot_limit",
      "Service organization creation bypassed max_chatbots"
    );
    dataOrThrow(
      await admin.from("subscriptions").update({ plan_id: managedPlans[0].id }).eq("id", subscriptionId),
      "restore managed plan"
    );
    if (managedPlans[0].max_chatbots > 1) {
      const createdThroughService = dataOrThrow(
        await admin.rpc("create_organization_for_user", {
          p_authenticated_user_id: ownerId,
          p_org_name: "Service-created organization",
          p_base_slug: `service-created-${randomUUID()}`,
        }),
        "create organization through service RPC"
      );
      assert(createdThroughService?.created, "Service organization creation did not succeed");
      rpcCreatedOrganizationId = createdThroughService.organizationId;
      const serviceMembership = dataOrThrow(
        await admin
          .from("organization_members")
          .select("role")
          .eq("organization_id", rpcCreatedOrganizationId)
          .eq("user_id", ownerId)
          .single(),
        "verify service-created owner membership"
      );
      assert(serviceMembership.role === "owner", "Service creation did not create an owner membership");
    }
    passed.push("service-only organization creation enforced the atomic chatbot quota");

    const signedIn = dataOrThrow(
      await anon.auth.signInWithPassword({ email: attackerEmail, password: attackerPassword }),
      "sign in disposable attacker user"
    );
    assert(signedIn.session, "Synthetic attacker did not receive a session");
    const forbiddenSelfJoin = await anon.from("organization_members").insert({
      organization_id: foreignOrganizationId,
      user_id: attackerId,
      role: "owner",
    });
    assert(forbiddenSelfJoin.error, "Authenticated user self-joined a foreign organization");
    const forbiddenSelfPromotion = await anon
      .from("organization_members")
      .update({ role: "owner" })
      .eq("organization_id", organizationId)
      .eq("user_id", attackerId);
    assert(forbiddenSelfPromotion.error, "Organization admin promoted themselves to owner");
    const forbiddenOwnerDemotion = await anon
      .from("organization_members")
      .update({ role: "member" })
      .eq("organization_id", organizationId)
      .eq("user_id", ownerId);
    assert(forbiddenOwnerDemotion.error, "Organization admin demoted the owner");
    const protectedMemberships = dataOrThrow(
      await admin
        .from("organization_members")
        .select("user_id,role")
        .eq("organization_id", organizationId)
        .in("user_id", [ownerId, attackerId]),
      "verify protected organization roles"
    );
    assert(
      protectedMemberships.some((row) => row.user_id === ownerId && row.role === "owner") &&
        protectedMemberships.some((row) => row.user_id === attackerId && row.role === "admin"),
      "Organization roles changed despite denied browser mutations"
    );
    const forbiddenDirectOrganization = await anon.from("organizations").insert({
      name: "Forbidden browser organization",
      slug: `forbidden-browser-${randomUUID()}`,
    });
    assert(forbiddenDirectOrganization.error, "Authenticated browser inserted an organization directly");
    const forbiddenLegacyCreate = await anon.rpc("create_organization", {
      org_name: "Forbidden legacy organization",
      org_slug: `forbidden-legacy-${randomUUID()}`,
    });
    assert(forbiddenLegacyCreate.error, "Authenticated browser executed the legacy organization RPC");
    const forbiddenServiceCreate = await anon.rpc("create_organization_for_user", {
      p_authenticated_user_id: attackerId,
      p_org_name: "Forbidden service organization",
      p_base_slug: `forbidden-service-${randomUUID()}`,
    });
    assert(forbiddenServiceCreate.error, "Authenticated browser executed service organization creation");
    const forbiddenAdminEscalation = await anon
      .from("profiles")
      .update({ platform_role: "admin" })
      .eq("id", attackerId);
    assert(forbiddenAdminEscalation.error, "Authenticated user changed their own platform role");
    dataOrThrow(
      await anon.from("profiles").update({ full_name: "SnapBot Secure Chat Verified" }).eq("id", attackerId),
      "update allowed self-service profile field"
    );
    const protectedProfile = dataOrThrow(
      await admin.from("profiles").select("platform_role,full_name").eq("id", attackerId).single(),
      "verify protected profile"
    );
    assert(protectedProfile.platform_role === "user", "Platform role changed despite denied update");
    assert(
      protectedProfile.full_name === "SnapBot Secure Chat Verified",
      "Allowed full-name update did not persist"
    );
    passed.push("organization self-join, role mutation, direct creation, and profile escalation denied");
    sentinelPath = `security-verification/${randomUUID()}.txt`;
    dataOrThrow(
      await admin.storage.from(STORAGE_BUCKET).upload(sentinelPath, new TextEncoder().encode("synthetic only")),
      "upload service-role sentinel"
    );
    const forbiddenDownload = await anon.storage.from(STORAGE_BUCKET).download(sentinelPath);
    const forbiddenUpload = await anon.storage
      .from(STORAGE_BUCKET)
      .upload(`security-verification/${randomUUID()}.txt`, new TextEncoder().encode("blocked"));
    assert(forbiddenDownload.error && forbiddenUpload.error, "Authenticated browser crossed Storage boundary");
    const forbiddenAuthenticatedRpc = await anon.rpc("release_chat_request", {
      p_request_id: randomUUID(),
      p_reason: "forbidden",
    });
    assert(forbiddenAuthenticatedRpc.error, "Authenticated browser executed a service-only RPC");
    passed.push("private Storage and privileged RPCs deny authenticated browser access");

    console.log(`Secure hosted chat integration: ${passed.length}/${passed.length} checks passed`);
    for (const item of passed) console.log(`PASS ${item}`);
  } finally {
    if (sentinelPath) await admin.storage.from(STORAGE_BUCKET).remove([sentinelPath]);
    if (rpcCreatedOrganizationId) {
      await admin.from("organizations").delete().eq("id", rpcCreatedOrganizationId);
    }
    if (foreignOrganizationCreated) {
      await admin.from("organizations").delete().eq("id", foreignOrganizationId);
    }
    if (testOrganizationCreated) {
      await admin.from("organizations").delete().eq("id", organizationId);
    }
    if (testUserCreated && ownerId) await admin.auth.admin.deleteUser(ownerId);
    if (attackerUserCreated && attackerId) await admin.auth.admin.deleteUser(attackerId);
  }
}

run().catch((error) => {
  console.error(`Secure hosted chat integration failed: ${error.message}`);
  process.exitCode = 1;
});
