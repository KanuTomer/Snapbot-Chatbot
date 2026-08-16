import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { mkdirSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

const MANIFEST_PATH = resolve(process.cwd(), ".benchmark", "benchmark-fixtures.json");
const FIXTURES = {
  candidate: {
    organizationId: "21000000-0000-4000-8000-000000000001",
    subscriptionId: "31000000-0000-4000-8000-000000000001",
    importJobId: "41000000-0000-4000-8000-000000000001",
    email: "snapbot-benchmark-candidate@synthetic.invalid",
    name: "SnapBot Candidate Benchmark",
    slug: "snapbot-candidate-benchmark-synthetic",
    widgetKey: "wk_benchmark_candidate_synthetic_only",
    originEnv: "SNAPBOT_BENCH_CANDIDATE_ORIGIN",
  },
  legacy: {
    organizationId: "21000000-0000-4000-8000-000000000002",
    subscriptionId: "31000000-0000-4000-8000-000000000002",
    importJobId: "41000000-0000-4000-8000-000000000002",
    email: "snapbot-benchmark-legacy@synthetic.invalid",
    name: "SnapBot Legacy Benchmark",
    slug: "snapbot-legacy-benchmark-synthetic",
    widgetKey: "wk_benchmark_legacy_synthetic_only",
    originEnv: "SNAPBOT_BENCH_LEGACY_ORIGIN",
  },
};

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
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

function dataOrThrow(result, label) {
  if (result.error) {
    throw new Error(`${label}: ${result.error.code ?? "error"} ${result.error.message}`);
  }
  return result.data;
}

function normalizedOrigin(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(`Invalid benchmark origin: ${value}`);
  }
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`Benchmark origins must not contain paths, queries, or fragments: ${value}`);
  }
  if (url.protocol === "http:" && !["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    throw new Error(`Non-local benchmark origins must use HTTPS: ${value}`);
  }
  return url.origin;
}

function originsFor(fixture) {
  const values = ["http://localhost:3000"];
  const configured = process.env[fixture.originEnv]?.trim();
  if (configured) values.push(configured);
  return [...new Set(values.map(normalizedOrigin))];
}

function deterministicUuid(namespace) {
  const bytes = createHash("sha256").update(namespace).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function findOrCreateSyntheticUser(admin, fixture) {
  for (let page = 1; page <= 10; page += 1) {
    const listed = dataOrThrow(
      await admin.auth.admin.listUsers({ page, perPage: 100 }),
      `list ${fixture.name} Auth user`,
    );
    const existing = listed.users.find((user) => user.email === fixture.email);
    if (existing) return existing.id;
    if (listed.users.length < 100) break;
  }

  const created = dataOrThrow(
    await admin.auth.admin.createUser({
      email: fixture.email,
      password: `T9!${randomUUID()}`,
      email_confirm: true,
      user_metadata: { full_name: fixture.name, synthetic: true },
    }),
    `create ${fixture.name} Auth user`,
  );
  return created.user.id;
}

async function upsertFixture(admin, planId, source, fixture, variant) {
  const ownerId = await findOrCreateSyntheticUser(admin, fixture);
  dataOrThrow(
    await admin.from("organizations").upsert(
      {
        id: fixture.organizationId,
        name: fixture.name,
        slug: fixture.slug,
        widget_key: fixture.widgetKey,
        knowledge_revision: source.organization.knowledge_revision,
      },
      { onConflict: "id" },
    ),
    `upsert ${variant} organization`,
  );
  dataOrThrow(
    await admin.from("organization_members").upsert(
      { organization_id: fixture.organizationId, user_id: ownerId, role: "owner" },
      { onConflict: "organization_id,user_id" },
    ),
    `upsert ${variant} membership`,
  );
  dataOrThrow(
    await admin.from("subscriptions").upsert(
      {
        id: fixture.subscriptionId,
        user_id: ownerId,
        plan_id: planId,
        status: "active",
        starts_at: new Date(Date.now() - 60_000).toISOString(),
        expires_at: new Date(Date.now() + 365 * 86_400_000).toISOString(),
        billing_period_start: new Date(
          Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
        ).toISOString(),
        credits_remaining: 5000,
        metadata: { syntheticBenchmark: true, variant },
      },
      { onConflict: "id" },
    ),
    `upsert ${variant} subscription`,
  );
  dataOrThrow(
    await admin.from("widget_settings").upsert(
      {
        ...source.settings,
        organization_id: fixture.organizationId,
        approved_origins: originsFor(fixture),
        chat_model: "gemini-3.5-flash-lite",
      },
      { onConflict: "organization_id" },
    ),
    `upsert ${variant} widget settings`,
  );
  dataOrThrow(
    await admin.from("import_jobs").upsert(
      {
        ...source.job,
        id: fixture.importJobId,
        organization_id: fixture.organizationId,
        user_id: ownerId,
        source_url: `https://synthetic.example.test/${variant}/litmustest`,
      },
      { onConflict: "id" },
    ),
    `upsert ${variant} import job`,
  );

  const pageIdMap = new Map();
  const pages = source.pages.map((page) => {
    const id = deterministicUuid(`snapbot-benchmark:${variant}:page:${page.id}`);
    pageIdMap.set(page.id, id);
    return { ...page, id, import_job_id: fixture.importJobId };
  });
  dataOrThrow(
    await admin.from("imported_pages").upsert(pages, { onConflict: "id" }),
    `upsert ${variant} pages`,
  );
  const chunks = source.chunks.map((chunk) => ({
    ...chunk,
    id: deterministicUuid(`snapbot-benchmark:${variant}:chunk:${chunk.id}`),
    organization_id: fixture.organizationId,
    import_job_id: fixture.importJobId,
    imported_page_id: pageIdMap.get(chunk.imported_page_id),
  }));
  dataOrThrow(
    await admin.from("document_chunks").upsert(chunks, { onConflict: "id" }),
    `upsert ${variant} chunks`,
  );
  dataOrThrow(
    await admin.from("chat_answer_cache").delete().eq("organization_id", fixture.organizationId),
    `clear ${variant} answer cache`,
  );
  return {
    organizationId: fixture.organizationId,
    ownerId,
    subscriptionId: fixture.subscriptionId,
    widgetKey: fixture.widgetKey,
    approvedOrigins: originsFor(fixture),
    pages: pages.length,
    chunks: chunks.length,
    credits: 5000,
  };
}

async function run() {
  loadEnvFile(resolve(process.cwd(), ".env.local"));
  loadEnvFile(resolve(process.cwd(), ".env.benchmark"));
  const url = required("NEXT_PUBLIC_SUPABASE_URL");
  const expectedProjectRef = required("SNAPBOT_BENCH_EXPECTED_PROJECT_REF");
  const sourceOrganizationId = required("SNAPBOT_BENCH_SOURCE_ORG_ID");
  if (!new URL(url).hostname.startsWith(`${expectedProjectRef}.`)) {
    throw new Error("Refusing to create fixtures outside the explicitly configured development project");
  }
  const admin = createClient(url, required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const organization = dataOrThrow(
    await admin
      .from("organizations")
      .select("id,knowledge_revision,slug")
      .eq("id", sourceOrganizationId)
      .single(),
    "load synthetic knowledge source",
  );
  if (!organization.slug.includes("synthetic")) {
    throw new Error("Refusing to clone a non-synthetic knowledge source");
  }
  const settings = dataOrThrow(
    await admin.from("widget_settings").select("*").eq("organization_id", sourceOrganizationId).single(),
    "load source widget settings",
  );
  const jobs = dataOrThrow(
    await admin
      .from("import_jobs")
      .select("*")
      .eq("organization_id", sourceOrganizationId)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1),
    "load source import job",
  );
  if (jobs.length !== 1) throw new Error("Synthetic source needs one completed import job");
  const pages = dataOrThrow(
    await admin.from("imported_pages").select("*").eq("import_job_id", jobs[0].id).order("id"),
    "load source pages",
  );
  const chunks = dataOrThrow(
    await admin.from("document_chunks").select("*").eq("organization_id", sourceOrganizationId).order("id"),
    "load source chunks",
  );
  if (pages.length === 0 || chunks.length === 0 || chunks.some((chunk) => !chunk.embedding)) {
    throw new Error("Synthetic source pages must have real embeddings before cloning");
  }
  const plans = dataOrThrow(
    await admin
      .from("plans")
      .select("id,slug,max_messages")
      .eq("active", true)
      .eq("allow_managed_api", true)
      .gte("max_messages", 1000)
      .order("max_messages", { ascending: false })
      .limit(1),
    "load benchmark plan",
  );
  if (plans.length !== 1) throw new Error("No managed benchmark plan is available");

  const source = { organization, settings, job: jobs[0], pages, chunks };
  const candidate = await upsertFixture(admin, plans[0].id, source, FIXTURES.candidate, "candidate");
  const legacy = await upsertFixture(admin, plans[0].id, source, FIXTURES.legacy, "legacy");
  const manifest = {
    generatedAt: new Date().toISOString(),
    projectRef: expectedProjectRef,
    model: "gemini-3.5-flash-lite",
    sourceOrganizationId,
    plan: plans[0].slug,
    candidate,
    legacy,
  };
  mkdirSync(dirname(MANIFEST_PATH), { recursive: true });
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  console.log("Benchmark fixtures are ready in the configured development project.");
  console.log(`Candidate: ${candidate.pages} pages, ${candidate.chunks} chunks, ${candidate.credits} credits`);
  console.log(`Legacy: ${legacy.pages} pages, ${legacy.chunks} chunks, ${legacy.credits} credits`);
  console.log(`Manifest: ${MANIFEST_PATH}`);
}

run().catch((error) => {
  console.error(`Benchmark fixture setup failed: ${error.message}`);
  process.exitCode = 1;
});
