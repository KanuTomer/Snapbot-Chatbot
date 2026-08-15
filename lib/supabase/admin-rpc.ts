import { createAdminClient } from "@/lib/supabase/admin";

type RpcResult = {
  data: unknown;
  error: { message: string } | null;
};

/** Bridge for migrations that are newer than the last generated DB types. */
export async function callAdminRpc(
  functionName: string,
  args: Record<string, unknown>
): Promise<RpcResult> {
  const admin = createAdminClient();
  // SupabaseClient.rpc reads client state through `this`. Keep the method
  // bound when crossing this intentionally untyped migration bridge.
  const rpc = admin.rpc.bind(admin) as unknown as (
    name: string,
    values: Record<string, unknown>
  ) => Promise<RpcResult>;
  return rpc(functionName, args);
}
