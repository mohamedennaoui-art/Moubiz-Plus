import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getAccessStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { hasApplicationAccess } = await import("./access.server");
    return { allowed: await hasApplicationAccess(context.supabase, context.userId) };
  });