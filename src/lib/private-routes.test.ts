import { beforeEach, describe, expect, it, vi } from "vitest";
const getUser = vi.hoisted(() => vi.fn());
const signOut = vi.hoisted(() => vi.fn());
const getAccessStatus = vi.hoisted(() => vi.fn());
vi.mock("@/lib/access.functions", () => ({ getAccessStatus }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser, signOut } } }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => options,
  Outlet: () => null,
  lazyRouteComponent: () => () => null,
  redirect: (options: unknown) => ({ redirect: options }),
}));
import { Route } from "../routes/_authenticated/route";
const gate = Route as unknown as { beforeLoad: (input: { location: { href: string } }) => Promise<{ user: { id: string } }>; ssr: boolean };
const urls = ["/dashboard", "/impot", "/contribution", "/echeances", "/factures", "/factures/nouvelle", "/factures/F-2026-002", "/factures/F-2026-002/modifier", "/profil", "/admin/utilisateurs"];
describe("shared private page session gate", () => {
  beforeEach(() => { vi.clearAllMocks(); getAccessStatus.mockResolvedValue({ allowed: true }); });
  it.each(urls)("redirects signed-out direct access to %s and preserves the requested URL", async (href) => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(gate.beforeLoad({ location: { href } })).rejects.toEqual({ redirect: { to: "/auth", search: { redirect: href }, replace: true } });
  });
  it("accepts a verified session", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "verified-user" } }, error: null });
    await expect(gate.beforeLoad({ location: { href: "/factures" } })).resolves.toEqual({ user: { id: "verified-user" } });
  });
  it("rejects a failed session verification", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "stale-user" } }, error: new Error("expired") });
    await expect(gate.beforeLoad({ location: { href: "/profil" } })).rejects.toMatchObject({ redirect: { to: "/auth" } });
  });
  it("signs out a non-allowed existing session", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "other-user" } }, error: null });
    getAccessStatus.mockResolvedValue({ allowed: false });
    await expect(gate.beforeLoad({ location: { href: "/factures" } })).rejects.toMatchObject({ redirect: { to: "/auth", search: { access: "denied" } } });
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  });
  it("fails closed if the backend check fails", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "other-user" } }, error: null });
    getAccessStatus.mockRejectedValue(new Error("unavailable"));
    await expect(gate.beforeLoad({ location: { href: "/factures" } })).rejects.toMatchObject({ redirect: { to: "/auth" } });
    expect(signOut).toHaveBeenCalled();
  });
});
