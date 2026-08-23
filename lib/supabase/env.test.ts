import { afterEach, describe, expect, it, vi } from "vitest";

import {
  supabasePublishableKey,
  supabaseSecretKey,
} from "@/lib/supabase/env";

describe("Supabase environment keys", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("prefers current publishable and secret keys", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-current");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-legacy");
    vi.stubEnv("SUPABASE_SECRET_KEY", "secret-current");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-legacy");

    expect(supabasePublishableKey()).toBe("publishable-current");
    expect(supabaseSecretKey()).toBe("secret-current");
  });

  it("accepts legacy keys as compatibility fallbacks", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-legacy");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-legacy");

    expect(supabasePublishableKey()).toBe("anon-legacy");
    expect(supabaseSecretKey()).toBe("service-legacy");
  });
});
