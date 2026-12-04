import { describe, expect, it } from "vitest";
import { VILLAGE_UPGRADES } from "../content";
import { createProfile } from "../save/profile";
import { ensureVillageRequests, nextBuild, nextBuildHint, villageProgress } from "./village";

describe("pedidos da vila", () => {
  it("cria um pedido por obra e conclui o das obras prontas", () => {
    const profile = createProfile();
    const first = VILLAGE_UPGRADES[0]?.key ?? "";
    profile.vila = [first];
    expect(ensureVillageRequests(profile)).toBe(true);
    expect(Object.keys(profile.pedidosVila)).toHaveLength(VILLAGE_UPGRADES.length);
    expect(profile.pedidosVila[first]).toBe("concluida");
    expect(ensureVillageRequests(profile)).toBe(false);
  });

  it("descarta pedidos de obras que não existem", () => {
    const profile = createProfile();
    profile.pedidosVila = { fantasma: "solicitada" };
    ensureVillageRequests(profile);
    expect(profile.pedidosVila["fantasma"]).toBeUndefined();
  });

  it("a próxima obra é a primeira que falta e o progresso conta as prontas", () => {
    const profile = createProfile();
    expect(nextBuild(profile)?.key).toBe(VILLAGE_UPGRADES[0]?.key);
    expect(villageProgress(profile)).toBe(0);
    profile.vila = VILLAGE_UPGRADES.map((u) => u.key);
    expect(nextBuild(profile)).toBeNull();
    expect(villageProgress(profile)).toBe(1);
  });
});

describe("chamada do resultado", () => {
  it("diz 'Ver próxima obra' quando falta material", () => {
    const profile = createProfile();
    const hint = nextBuildHint(profile);
    expect(hint?.state).toBe("faltam");
    expect(hint?.label).toBe("Ver próxima obra");
    expect(Object.keys(hint?.missing ?? {}).length).toBeGreaterThan(0);
  });

  it("diz 'Construir na vila' quando há material", () => {
    const profile = createProfile();
    for (const key of ["papel", "plastico", "vidro", "metal"]) profile.recursos[key] = 500;
    const hint = nextBuildHint(profile);
    expect(hint?.state).toBe("pronta");
    expect(hint?.label).toBe("Construir na vila");
  });

  it("não chama quando tudo está construído", () => {
    const profile = createProfile();
    profile.vila = VILLAGE_UPGRADES.map((u) => u.key);
    expect(nextBuildHint(profile)).toBeNull();
  });
});
