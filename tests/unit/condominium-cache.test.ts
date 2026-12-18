import { beforeEach, describe, expect, it, vi } from "vitest";

const cacheStore = new Map<string, { value: unknown; tags: string[] }>();
let currentOrgId = "org-a";
let dbCallCountByOrg: Record<string, number> = {};

vi.mock("next/cache", () => ({
  unstable_cache: (
    fn: (...args: unknown[]) => Promise<unknown>,
    keyParts: string[],
    options?: { tags?: string[] },
  ) => {
    return async (...args: unknown[]) => {
      const cacheKey = JSON.stringify({ keyParts, args });
      const cached = cacheStore.get(cacheKey);
      if (cached) {
        return cached.value;
      }
      const value = await fn(...args);
      cacheStore.set(cacheKey, { value, tags: options?.tags ?? [] });
      return value;
    };
  },
  revalidateTag: (tag: string) => {
    for (const [key, entry] of cacheStore.entries()) {
      if (entry.tags.includes(tag)) {
        cacheStore.delete(key);
      }
    }
  },
}));

vi.mock("@/src/services/auth.service", () => ({
  getCurrentSessionContext: vi.fn(async () => ({
    userId: `user-${currentOrgId}`,
    email: `user@${currentOrgId}.local`,
    profile: { role: "admin" },
    organization: { id: currentOrgId, name: currentOrgId, slug: currentOrgId },
  })),
}));

vi.mock("@/src/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: () => ({
      select: () => ({
        eq: (_col: string, orgId: string) => ({
          is: () => ({
            order: async () => {
              dbCallCountByOrg[orgId] = (dbCallCountByOrg[orgId] ?? 0) + 1;
              return {
                data: [
                  {
                    id: `condo-${orgId}`,
                    organization_id: orgId,
                    name: `Condomínio ${orgId}`,
                    active: true,
                  },
                ],
                error: null,
              };
            },
          }),
        }),
      }),
      insert: () => ({
        select: () => ({
          single: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  })),
}));

vi.mock("@/src/lib/nextcloud", () => ({
  ensureCondominiumFoldersInNextcloud: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/src/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({
            data: {
              id: "new-condo",
              organization_id: currentOrgId,
              name: "Novo Condo A",
            },
            error: null,
          }),
        }),
      }),
    }),
  })),
}));

import {
  createCondominium,
  listCondominiums,
} from "@/src/services/condominium.service";

describe("condominium cache multi-tenant isolation", () => {
  beforeEach(() => {
    cacheStore.clear();
    dbCallCountByOrg = {};
  });

  it("não compartilha entradas de cache entre duas organizações diferentes", async () => {
    currentOrgId = "org-a";
    const resA1 = await listCondominiums();
    const resA2 = await listCondominiums();

    currentOrgId = "org-b";
    const resB1 = await listCondominiums();
    const resB2 = await listCondominiums();

    expect(resA1.ok).toBe(true);
    expect(resA1.data?.[0]?.organization_id).toBe("org-a");
    expect(resA2.data?.[0]?.organization_id).toBe("org-a");

    expect(resB1.ok).toBe(true);
    expect(resB1.data?.[0]?.organization_id).toBe("org-b");
    expect(resB2.data?.[0]?.organization_id).toBe("org-b");

    // Cada empresa consulta o banco apenas 1 vez (cache hit na 2ª chamada)
    expect(dbCallCountByOrg["org-a"]).toBe(1);
    expect(dbCallCountByOrg["org-b"]).toBe(1);
  });

  it("invalidação por tag da org-a não afeta o cache da org-b", async () => {
    currentOrgId = "org-a";
    await listCondominiums();

    currentOrgId = "org-b";
    await listCondominiums();

    expect(dbCallCountByOrg["org-a"]).toBe(1);
    expect(dbCallCountByOrg["org-b"]).toBe(1);

    // Mutação na org-a invalida apenas a tag condominiums:org-a
    currentOrgId = "org-a";
    await createCondominium({
      name: "Novo Condo A",
      cnpj: "11222333000181",
      manager_name: "Gestor A",
      manager_email: "gestor@orga.com",
      address: "Rua A, 100",
      notice_days: 10,
      notice_days_confirmed: true,
    } as Parameters<typeof createCondominium>[0]);

    // org-a deve ir ao banco novamente; org-b continua servida do cache
    await listCondominiums();
    currentOrgId = "org-b";
    await listCondominiums();

    expect(dbCallCountByOrg["org-a"]).toBe(2);
    expect(dbCallCountByOrg["org-b"]).toBe(1);
  });
});
