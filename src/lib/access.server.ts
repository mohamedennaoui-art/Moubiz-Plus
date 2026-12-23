import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function hasApplicationAccess(supabase: SupabaseClient<Database>, userId: string): Promise<boolean> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== userId) return false;
  const { data: allowed, error: accessError } = await supabase.rpc("is_allowed_user");
  return !accessError && allowed === true;
}