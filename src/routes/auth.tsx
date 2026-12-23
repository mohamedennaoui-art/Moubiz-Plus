import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { safeReturnTo } from "@/lib/auth-navigation";
import { getAccessStatus } from "@/lib/access.functions";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string; access?: "denied" } => ({
    ...(typeof search["redirect"] === "string" ? { redirect: safeReturnTo(search["redirect"]) } : {}),
    ...(search["access"] === "denied" ? { access: "denied" as const } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Connexion | Moubiz Plus" },
      { name: "description", content: "Connectez-vous à votre espace privé Moubiz Plus par email." },
      { property: "og:title", content: "Connexion | Moubiz Plus" },
      { property: "og:description", content: "Connectez-vous à votre espace privé Moubiz Plus par email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { redirect: returnTo, access } = Route.useSearch();
  const checkAccess = useServerFn(getAccessStatus);
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(access === "denied" ? "Accès réservé aux comptes autorisés." : null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg("Email ou mot de passe incorrect, ou email non confirmé.");
      else {
        let allowed = false;
        try { allowed = (await checkAccess()).allowed; } catch { /* Fail closed. */ }
        if (!allowed) {
          await queryClient.cancelQueries();
          queryClient.clear();
          await supabase.auth.signOut({ scope: "local" });
          setMsg("Accès réservé aux comptes autorisés.");
        } else await navigate({ href: safeReturnTo(returnTo ?? "/dashboard"), replace: true });
      }
    } catch {
      setMsg("Connexion impossible. Veuillez réessayer.");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm";
  return (
    <AppShell>
      <div className="mx-auto max-w-sm rounded-xl border border-border bg-card p-6">
        <h1 className="text-lg font-bold text-foreground">
          Connexion
        </h1>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input className={input} type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className={input} type="password" required minLength={6} placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button disabled={busy} className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">
            Se connecter
          </button>
        </form>
        {msg && <p className="mt-3 text-sm text-muted-foreground">{msg}</p>}
      </div>
    </AppShell>
  );
}
