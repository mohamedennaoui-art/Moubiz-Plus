import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { getAccessStatus } from "@/lib/access.functions";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth", search: { redirect: location.href }, replace: true });
    let allowed = false;
    try { allowed = (await getAccessStatus()).allowed; } catch { /* Fail closed. */ }
    if (!allowed) {
      await supabase.auth.signOut({ scope: "local" });
      throw redirect({ to: "/auth", search: { access: "denied", redirect: location.href }, replace: true });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
