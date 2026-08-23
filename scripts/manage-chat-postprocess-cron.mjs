import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { createClient } from "@supabase/supabase-js";

const ACTIONS = new Set(["configure", "status", "disable"]);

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

function optional(name) {
  return process.env[name]?.trim() || null;
}

function serviceKey() {
  return process.env.SUPABASE_SECRET_KEY?.trim()
    || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    || required("SUPABASE_SECRET_KEY");
}

function assertExpectedProject(url, expectedRef) {
  const hostname = new URL(url).hostname;
  if (hostname !== `${expectedRef}.supabase.co`) {
    throw new Error(
      `Refusing to manage Cron: Supabase URL does not match expected project ${expectedRef}`,
    );
  }
}

function parseAction() {
  const action = process.argv[2] ?? "status";
  if (!ACTIONS.has(action)) {
    throw new Error("Usage: npm run cron:chat -- configure|status|disable [--delete-secrets]");
  }
  return action;
}

async function rpc(admin, name, parameters = undefined) {
  const result = await admin.rpc(name, parameters);
  if (result.error) {
    throw new Error(`${name} failed: ${result.error.code ?? "error"} ${result.error.message}`);
  }
  return result.data;
}

async function run() {
  loadEnvFile(resolve(process.cwd(), ".env.local"));
  loadEnvFile(resolve(process.cwd(), ".env.chat-postprocess.local"));

  const action = parseAction();
  const supabaseUrl = required("NEXT_PUBLIC_SUPABASE_URL");
  assertExpectedProject(
    supabaseUrl,
    required("CHAT_POSTPROCESS_EXPECTED_PROJECT_REF"),
  );

  const admin = createClient(
    supabaseUrl,
    serviceKey(),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  let result;
  if (action === "configure") {
    result = await rpc(admin, "configure_chat_postprocess_cron", {
      p_worker_base_url: required("CHAT_POSTPROCESS_WORKER_ORIGIN"),
      p_worker_token: required("CHAT_POSTPROCESS_WORKER_TOKEN"),
      p_vercel_protection_bypass: optional("CHAT_POSTPROCESS_VERCEL_BYPASS"),
    });
  } else if (action === "disable") {
    result = await rpc(admin, "disable_chat_postprocess_cron", {
      p_delete_secrets: process.argv.includes("--delete-secrets"),
    });
  } else {
    result = await rpc(admin, "get_chat_postprocess_cron_status");
  }

  console.log(JSON.stringify(result, null, 2));
}

run().catch((error) => {
  console.error(`Chat post-processing Cron ${process.argv[2] ?? "status"} failed: ${error.message}`);
  process.exitCode = 1;
});
