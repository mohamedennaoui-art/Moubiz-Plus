import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { hasApplicationAccess } from "./access.server";

describe("application access trusts only the database and verified identity", () => {
  it.each(["moubizplus@gmail.com", "mohamed.ennaoui@gmail.com"])("accepts %s when the database permits it", async (email) => {
    const client = { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u", email } }, error: null }) }, rpc: vi.fn().mockResolvedValue({ data: true, error: null }) };
    expect(await hasApplicationAccess(client as unknown as SupabaseClient<Database>, "u")).toBe(true);
    expect(client.rpc).toHaveBeenCalledWith("is_allowed_user");
  });
  it.each([{ data: false, error: null }, { data: true, error: new Error("failed") }, { data: null, error: null }])("rejects a denied or failed database check", async (result) => {
    const client = { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u" } }, error: null }) }, rpc: vi.fn().mockResolvedValue(result) };
    expect(await hasApplicationAccess(client as unknown as SupabaseClient<Database>, "u")).toBe(false);
  });
  it("rejects mismatched identity before querying access", async () => {
    const client = { auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "other" } }, error: null }) }, rpc: vi.fn() };
    expect(await hasApplicationAccess(client as unknown as SupabaseClient<Database>, "u")).toBe(false);
    expect(client.rpc).not.toHaveBeenCalled();
  });
});