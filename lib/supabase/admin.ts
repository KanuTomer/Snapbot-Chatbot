import { createClient } from "@supabase/supabase-js";

import { supabaseSecretKey, supabaseUrl } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

export function createAdminClient() {
  return createClient<Database>(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
