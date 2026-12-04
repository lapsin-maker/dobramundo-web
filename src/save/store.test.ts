// Repositório de perfis: a lógica compartilhada roda nas duas implementações (memória e IndexedDB simulado).
// O IndexedDB é o do pacote fake-indexeddb, passado como fábrica (nada vira global).

import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FutureProfileError, createProfile, profileToJson } from "./profile";
import {
  BackedProfileRepository,
  IndexedDbBackend,
  IndexedDbProfileRepository,
  MemoryBackend,
  MemoryProfileRepository,
  PROFILE_SLOT_LIMIT,
  ProfileLimitError,
  ProfileNotFoundError,
} from "./store";
import type { ProfileRepository, StoredProfile } from "./store";

const makers: [string, () => ProfileRepository][] = [
  ["memória", () => new MemoryProfileRepository()],
  ["IndexedDB", () => new IndexedDbProfileRepository({ factory: new IDBFactory() })],
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(makers)("ProfileRepository (%s)", (_name, make) => {
  it("começa vazio e cria pilotos com rótulos Piloto N", async () => {
    const repo = make();
    expect(await repo.list()).toEqual([]);
    const a = await repo.create();
    const b = await repo.create();
    expect(a.id).toMatch(/^[0-9a-f]{32}$/);
    expect(a.id).not.toBe(b.id);
    const list = await repo.list();
    expect(list.map((s) => s.label)).toEqual(["Piloto 1", "Piloto 2"]);
    expect(list[0]).toMatchObject({ stars: 0, flights: 0, readable: true });
    expect(Number.isNaN(Date.parse(list[0]?.updatedAt ?? ""))).toBe(false);
  });

  it("limita a 8 pilotos", async () => {
    const repo = make();
    for (let i = 0; i < PROFILE_SLOT_LIMIT; i += 1) await repo.create();
    await expect(repo.create()).rejects.toBeInstanceOf(ProfileLimitError);
    await expect(repo.importJson(JSON.stringify(profileToJson(createProfile())))).rejects.toBeInstanceOf(
      ProfileLimitError,
    );
    expect(await repo.list()).toHaveLength(8);
  });

  it("perfil ida e volta (test_perfil_ida_e_volta)", async () => {
    const repo = make();
    const { id, profile } = await repo.create();
    profile.recursos["metal"] = 7;
    profile.vila = ["horta"];
    profile.estrelas = { amazonia: 2 };
    profile.voos = 3;
    profile.opcoes.altoContraste = true;
    await repo.save(id, profile);
    const loaded = await repo.load(id);
    expect(loaded.recursos["metal"]).toBe(7);
    expect(loaded.vila).toEqual(["horta"]);
    expect(loaded.estrelas).toEqual({ amazonia: 2 });
    expect(loaded.opcoes.altoContraste).toBe(true);
    expect(await repo.list()).toMatchObject([{ stars: 2, flights: 3 }]);
  });

  it("slots independentes (test_slots_independentes)", async () => {
    const repo = make();
    const a = await repo.create();
    const b = await repo.create();
    a.profile.pontos = 31;
    a.profile.consentimento = true;
    b.profile.pontos = 4;
    await repo.save(a.id, a.profile);
    await repo.save(b.id, b.profile);
    expect((await repo.load(a.id)).pontos).toBe(31);
    expect((await repo.load(a.id)).consentimento).toBe(true);
    expect((await repo.load(b.id)).pontos).toBe(4);
    expect((await repo.load(b.id)).consentimento).toBe(false);
  });

  it("save e load de piloto inexistente", async () => {
    const repo = make();
    await expect(repo.load("nada")).rejects.toBeInstanceOf(ProfileNotFoundError);
    await expect(repo.save("nada", createProfile())).rejects.toBeInstanceOf(ProfileNotFoundError);
  });

  it("remove e libera vaga; último usado", async () => {
    const repo = make();
    const a = await repo.create();
    const b = await repo.create();
    expect(await repo.lastUsed()).toBeNull();
    expect(await repo.setLastUsed("desconhecido")).toBe(false);
    expect(await repo.setLastUsed(b.id)).toBe(true);
    expect(await repo.lastUsed()).toBe(b.id);
    await repo.remove(b.id);
    expect(await repo.lastUsed()).toBeNull();
    expect((await repo.list()).map((s) => s.id)).toEqual([a.id]);
  });

  it("exporta e importa (round trip) como o Python", async () => {
    const repo = make();
    const { id, profile } = await repo.create();
    profile.pontos = 99;
    profile.padroesComprados = ["kraft"];
    await repo.save(id, profile);
    const text = await repo.exportJson(id);
    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(parsed["pontos"]).toBe(99);
    expect(parsed["padroes_comprados"]).toEqual(["kraft"]);
    expect(parsed["versao"]).toBe(2);
    const imported = await repo.importJson(text);
    expect(imported.id).not.toBe(id);
    expect(imported.profile.pontos).toBe(99);
    expect((await repo.load(imported.id)).padroesComprados).toEqual(["kraft"]);
  });

  it("importação recusa o que não é perfil, com mensagem em português", async () => {
    const repo = make();
    await expect(repo.importJson("{quebrado")).rejects.toThrow("O arquivo não é um JSON válido.");
    await expect(repo.importJson("[1,2]")).rejects.toThrow(/objeto JSON/);
    await expect(repo.importJson('{"versao": 7}')).rejects.toBeInstanceOf(FutureProfileError);
    expect(await repo.list()).toEqual([]);
  });

  it("importa um save do Python com campos ruins sem lançar", async () => {
    const repo = make();
    const { profile } = await repo.importJson(
      JSON.stringify({ versao: 1, voos: 2, modo: "turbo", pontos: "x", estrelas: { amazonia: 9 } }),
    );
    expect(profile.modo).toBe("normal");
    expect(profile.apoioEscolhido).toBe(true);
    expect(profile.estrelas).toEqual({ amazonia: 3 });
  });
});

/** Repositório com acesso direto aos registros, para simular danos. */
function withBackend(): { repo: BackedProfileRepository; backend: MemoryBackend } {
  const backend = new MemoryBackend();
  return { repo: new BackedProfileRepository(() => Promise.resolve(backend)), backend };
}

async function stored(backend: MemoryBackend, id: string): Promise<StoredProfile> {
  const rec = await backend.get(id);
  if (rec === undefined) throw new Error("sem registro");
  return rec;
}

describe("recuperação", () => {
  it("cópia anterior recupera registro danificado e preserva o original", async () => {
    const { repo, backend } = withBackend();
    const { id, profile } = await repo.create();
    profile.pontos = 10;
    await repo.save(id, profile);
    profile.pontos = 25;
    await repo.save(id, profile);
    const rec = await stored(backend, id);
    await backend.put({ ...rec, data: "lixo" });

    const { profile: loaded, notice } = await repo.loadWithNotice(id);
    expect(loaded.pontos).toBe(10);
    expect(notice).toMatch(/salvamento íntegro/);
    expect((await stored(backend, id)).corrupt).toBe("lixo");
    expect((await repo.load(id)).pontos).toBe(10);
    expect((await repo.list())[0]?.readable).toBe(true);
  });

  it("sem cópia íntegra avisa e abre perfil novo guardando o original", async () => {
    const { repo, backend } = withBackend();
    const { id } = await repo.create();
    await backend.put({ ...(await stored(backend, id)), data: [1, 2], backups: ["x", null] });
    expect((await repo.list())[0]?.readable).toBe(false);
    const { profile, notice } = await repo.loadWithNotice(id);
    expect(profile.pontos).toBe(0);
    expect(notice).toMatch(/danificado/);
    expect((await stored(backend, id)).corrupt).toEqual([1, 2]);
  });

  it("mantém só as duas últimas gravações diferentes", async () => {
    const { repo, backend } = withBackend();
    const { id, profile } = await repo.create();
    for (const pontos of [1, 2, 3, 4]) {
      profile.pontos = pontos;
      await repo.save(id, profile);
    }
    await repo.save(id, profile); // igual à anterior: não gasta cópia
    const rec = await stored(backend, id);
    expect(rec.backups.map((b) => (b as Record<string, unknown>)["pontos"])).toEqual([3, 2]);
  });

  it("registro de versão futura fica intacto (test_future_profile_is_preserved)", async () => {
    const { repo, backend } = withBackend();
    const { id } = await repo.create();
    const future = { versao: 999, future: { important: true } };
    await backend.put({ ...(await stored(backend, id)), data: future });
    await expect(repo.load(id)).rejects.toBeInstanceOf(FutureProfileError);
    await expect(repo.save(id, createProfile())).rejects.toThrow(/mais nova/);
    expect((await stored(backend, id)).data).toEqual(future);
    expect(await repo.list()).toMatchObject([{ readable: false }]);
    expect((await backend.list()).filter((r) => r.corrupt !== null)).toEqual([]);
  });
});

describe("IndexedDbProfileRepository", () => {
  it("persiste entre instâncias do mesmo banco e guarda o último usado", async () => {
    const factory = new IDBFactory();
    const first = new IndexedDbProfileRepository({ factory });
    const { id, profile } = await first.create();
    profile.pontos = 77;
    await first.save(id, profile);
    await first.setLastUsed(id);
    expect(await first.isPersistent()).toBe(true);

    const second = new IndexedDbProfileRepository({ factory });
    expect(await second.lastUsed()).toBe(id);
    expect((await second.load(id)).pontos).toBe(77);
  });

  it("usa o banco 'dobramundo' com a object store 'perfis'", async () => {
    const factory = new IDBFactory();
    await new IndexedDbProfileRepository({ factory }).create();
    const backend = await IndexedDbBackend.open(factory, "dobramundo");
    expect(await backend.list()).toHaveLength(1);
  });

  it("sem IndexedDB cai para a memória com aviso no console", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const repo = new IndexedDbProfileRepository({ factory: null });
    const { id } = await repo.create();
    expect((await repo.list()).map((s) => s.id)).toEqual([id]);
    expect(await repo.isPersistent()).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("IndexedDB indisponível");
  });

  it("falha ao abrir (modo privado) também cai para a memória", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const factory = {
      open() {
        throw new Error("modo privado");
      },
    } as unknown as IDBFactory;
    const repo = new IndexedDbProfileRepository({ factory });
    await repo.create();
    expect(await repo.list()).toHaveLength(1);
    expect(await repo.isPersistent()).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("modo privado");
  });
});
