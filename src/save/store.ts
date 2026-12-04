// Repositório de perfis (vários pilotos), portado de dobramundo/persistence.py.
// A lógica (limite, recuperação, cópias anteriores, importação) é única; o que muda é onde os registros ficam.

import { FutureProfileError, ProfileError, createProfile, profileFromJson, profileToJson, totalStars } from "./profile";
import type { JsonObject, Profile } from "./profile";
import { SCHEMA_VERSION } from "./profile";

export const PROFILE_SLOT_LIMIT = 8;
export const DB_NAME = "dobramundo";
export const STORE_PROFILES = "perfis";
const STORE_META = "meta";
const META_LAST_USED = "ultimo";
const BACKUP_COUNT = 2;

export interface ProfileSummary {
  id: string;
  /** "Piloto N", pela ordem de criação (o Python não guarda nomes). */
  label: string;
  stars: number;
  flights: number;
  /** Data ISO da última gravação. */
  updatedAt: string;
  /** false quando o registro é de versão futura ou está danificado. */
  readable: boolean;
}

export interface LoadedProfile {
  profile: Profile;
  /** Aviso para mostrar ao supervisor (recuperação de cópia anterior, registro danificado). */
  notice: string | null;
}

export interface ProfileRepository {
  list(): Promise<ProfileSummary[]>;
  load(id: string): Promise<Profile>;
  loadWithNotice(id: string): Promise<LoadedProfile>;
  save(id: string, profile: Profile): Promise<void>;
  create(): Promise<{ id: string; profile: Profile }>;
  remove(id: string): Promise<void>;
  exportJson(id: string): Promise<string>;
  importJson(text: string): Promise<{ id: string; profile: Profile }>;
  /** Último piloto usado, se ainda existir. */
  lastUsed(): Promise<string | null>;
  setLastUsed(id: string): Promise<boolean>;
}

export class ProfileLimitError extends Error {
  constructor() {
    super(`Limite de ${PROFILE_SLOT_LIMIT} pilotos atingido. Remova um piloto antes de criar outro.`);
    this.name = "ProfileLimitError";
  }
}

export class ProfileNotFoundError extends Error {
  constructor(id: string) {
    super(`Piloto não encontrado (${id}).`);
    this.name = "ProfileNotFoundError";
  }
}

/** Registro guardado: o documento do perfil no formato do Python, mais cópias de segurança. */
export interface StoredProfile {
  id: string;
  createdAt: string;
  updatedAt: string;
  data: unknown;
  /** Gravações íntegras anteriores, a mais recente primeiro. */
  backups: unknown[];
  /** Documento danificado preservado na última recuperação. */
  corrupt: unknown;
}

export interface StorageBackend {
  list(): Promise<StoredProfile[]>;
  get(id: string): Promise<StoredProfile | undefined>;
  put(record: StoredProfile): Promise<void>;
  delete(id: string): Promise<void>;
  getMeta(key: string): Promise<unknown>;
  setMeta(key: string, value: unknown): Promise<void>;
}

export class MemoryBackend implements StorageBackend {
  private readonly records = new Map<string, StoredProfile>();
  private readonly meta = new Map<string, unknown>();

  list(): Promise<StoredProfile[]> {
    return Promise.resolve([...this.records.values()].map((r) => structuredClone(r)));
  }
  get(id: string): Promise<StoredProfile | undefined> {
    const found = this.records.get(id);
    return Promise.resolve(found === undefined ? undefined : structuredClone(found));
  }
  put(record: StoredProfile): Promise<void> {
    this.records.set(record.id, structuredClone(record));
    return Promise.resolve();
  }
  delete(id: string): Promise<void> {
    this.records.delete(id);
    return Promise.resolve();
  }
  getMeta(key: string): Promise<unknown> {
    return Promise.resolve(this.meta.get(key));
  }
  setMeta(key: string, value: unknown): Promise<void> {
    if (value === undefined || value === null) this.meta.delete(key);
    else this.meta.set(key, value);
    return Promise.resolve();
  }
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error("falha no IndexedDB"));
    };
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve();
    };
    tx.onerror = () => {
      reject(tx.error ?? new Error("falha no IndexedDB"));
    };
    tx.onabort = () => {
      reject(tx.error ?? new Error("transação cancelada no IndexedDB"));
    };
  });
}

export class IndexedDbBackend implements StorageBackend {
  private constructor(private readonly db: IDBDatabase) {}

  static open(factory: IDBFactory, name: string): Promise<IndexedDbBackend> {
    return new Promise((resolve, reject) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROFILES)) db.createObjectStore(STORE_PROFILES, { keyPath: "id" });
        if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: "key" });
      };
      req.onsuccess = () => {
        resolve(new IndexedDbBackend(req.result));
      };
      req.onerror = () => {
        reject(req.error ?? new Error("não foi possível abrir o IndexedDB"));
      };
      req.onblocked = () => {
        reject(new Error("abertura do IndexedDB bloqueada"));
      };
    });
  }

  async list(): Promise<StoredProfile[]> {
    const tx = this.db.transaction(STORE_PROFILES, "readonly");
    return (await request(tx.objectStore(STORE_PROFILES).getAll())) as StoredProfile[];
  }
  async get(id: string): Promise<StoredProfile | undefined> {
    const tx = this.db.transaction(STORE_PROFILES, "readonly");
    return (await request(tx.objectStore(STORE_PROFILES).get(id))) as StoredProfile | undefined;
  }
  async put(record: StoredProfile): Promise<void> {
    const tx = this.db.transaction(STORE_PROFILES, "readwrite");
    tx.objectStore(STORE_PROFILES).put(record);
    await transactionDone(tx);
  }
  async delete(id: string): Promise<void> {
    const tx = this.db.transaction(STORE_PROFILES, "readwrite");
    tx.objectStore(STORE_PROFILES).delete(id);
    await transactionDone(tx);
  }
  async getMeta(key: string): Promise<unknown> {
    const tx = this.db.transaction(STORE_META, "readonly");
    const found = (await request(tx.objectStore(STORE_META).get(key))) as { value: unknown } | undefined;
    return found?.value;
  }
  async setMeta(key: string, value: unknown): Promise<void> {
    const tx = this.db.transaction(STORE_META, "readwrite");
    if (value === undefined || value === null) tx.objectStore(STORE_META).delete(key);
    else tx.objectStore(STORE_META).put({ key, value });
    await transactionDone(tx);
  }
}

function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID().replaceAll("-", "");
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function documentVersion(data: unknown): number | null {
  if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
  const version = (data as JsonObject)["versao"];
  return typeof version === "number" && Number.isInteger(version) ? version : null;
}

function isFutureDocument(data: unknown): boolean {
  const version = documentVersion(data);
  return version !== null && version > SCHEMA_VERSION;
}

function readable(data: unknown): Profile | null {
  try {
    return profileFromJson(data);
  } catch {
    return null;
  }
}

const FUTURE_MESSAGE = "Este piloto foi salvo por uma versão mais nova. Atualize o jogo; o registro foi preservado.";

/** Lógica compartilhada; só depende do StorageBackend (IndexedDB ou memória). */
export class BackedProfileRepository implements ProfileRepository {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly backend: () => Promise<StorageBackend>) {}

  /** Serializa as operações desta aba para que ler-e-gravar não se cruze. */
  private run<T>(task: (backend: StorageBackend) => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => task(await this.backend()));
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async sorted(backend: StorageBackend): Promise<StoredProfile[]> {
    const all = await backend.list();
    return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  }

  list(): Promise<ProfileSummary[]> {
    return this.run(async (backend) => {
      const all = await this.sorted(backend);
      return all.map((rec, index) => {
        const profile = isFutureDocument(rec.data) ? null : readable(rec.data);
        return {
          id: rec.id,
          label: `Piloto ${index + 1}`,
          stars: profile ? totalStars(profile) : 0,
          flights: profile ? profile.voos : 0,
          updatedAt: rec.updatedAt,
          readable: profile !== null,
        };
      });
    });
  }

  async load(id: string): Promise<Profile> {
    return (await this.loadWithNotice(id)).profile;
  }

  loadWithNotice(id: string): Promise<LoadedProfile> {
    return this.run(async (backend) => {
      const rec = await backend.get(id);
      if (rec === undefined) throw new ProfileNotFoundError(id);
      if (isFutureDocument(rec.data)) throw new FutureProfileError(FUTURE_MESSAGE);
      const profile = readable(rec.data);
      if (profile !== null) return { profile, notice: null };
      // Documento danificado: preserva o original e tenta as cópias anteriores, da mais nova para a mais antiga.
      for (const backup of rec.backups) {
        const recovered = readable(backup);
        if (recovered === null) continue;
        await backend.put({ ...rec, data: profileToJson(recovered), corrupt: rec.data });
        return {
          profile: recovered,
          notice: "Recuperei o último salvamento íntegro. Confira se o progresso recente aparece.",
        };
      }
      const fresh = createProfile();
      await backend.put({ ...rec, data: profileToJson(fresh), corrupt: rec.data });
      return {
        profile: fresh,
        notice: "O registro do piloto estava danificado; guardei uma cópia. Confira os dados carregados.",
      };
    });
  }

  save(id: string, profile: Profile): Promise<void> {
    return this.run(async (backend) => {
      const rec = await backend.get(id);
      if (rec === undefined) throw new ProfileNotFoundError(id);
      if (isFutureDocument(rec.data)) throw new FutureProfileError(FUTURE_MESSAGE);
      const data = profileToJson(profile);
      let backups = rec.backups;
      // Mantém as duas últimas gravações íntegras e diferentes (backup e backup.1 do Python).
      if (readable(rec.data) !== null && JSON.stringify(rec.data) !== JSON.stringify(data)) {
        backups = [rec.data, ...rec.backups].slice(0, BACKUP_COUNT);
      }
      await backend.put({ ...rec, data, backups, updatedAt: new Date().toISOString() });
    });
  }

  create(): Promise<{ id: string; profile: Profile }> {
    return this.run((backend) => this.insert(backend, createProfile()));
  }

  private async insert(backend: StorageBackend, profile: Profile): Promise<{ id: string; profile: Profile }> {
    if ((await backend.list()).length >= PROFILE_SLOT_LIMIT) throw new ProfileLimitError();
    const now = new Date().toISOString();
    const id = newId();
    await backend.put({ id, createdAt: now, updatedAt: now, data: profileToJson(profile), backups: [], corrupt: null });
    return { id, profile };
  }

  remove(id: string): Promise<void> {
    return this.run(async (backend) => {
      await backend.delete(id);
      if ((await backend.getMeta(META_LAST_USED)) === id) await backend.setMeta(META_LAST_USED, null);
    });
  }

  async exportJson(id: string): Promise<string> {
    const profile = await this.load(id);
    return JSON.stringify(profileToJson(profile), null, 2);
  }

  importJson(text: string): Promise<{ id: string; profile: Profile }> {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return Promise.reject(new ProfileError("O arquivo não é um JSON válido."));
    }
    let profile: Profile;
    try {
      profile = profileFromJson(data);
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new ProfileError("Perfil inválido."));
    }
    return this.run((backend) => this.insert(backend, profile));
  }

  lastUsed(): Promise<string | null> {
    return this.run(async (backend) => {
      const id = await backend.getMeta(META_LAST_USED);
      if (typeof id !== "string") return null;
      return (await backend.get(id)) === undefined ? null : id;
    });
  }

  setLastUsed(id: string): Promise<boolean> {
    return this.run(async (backend) => {
      if ((await backend.get(id)) === undefined) return false;
      await backend.setMeta(META_LAST_USED, id);
      return true;
    });
  }
}

/** Perfis só na memória (testes e modo privado): somem ao recarregar a página. */
export class MemoryProfileRepository extends BackedProfileRepository {
  constructor() {
    const backend = new MemoryBackend();
    super(() => Promise.resolve(backend));
  }
}

export interface IndexedDbOptions {
  /** Fábrica do IndexedDB (padrão: a do navegador). `null` simula a indisponibilidade. */
  factory?: IDBFactory | null | undefined;
  name?: string | undefined;
}

function makeOpener(options: IndexedDbOptions): () => Promise<StorageBackend> {
  const factory =
    options.factory === undefined ? (globalThis as { indexedDB?: IDBFactory }).indexedDB : options.factory;
  const name = options.name ?? DB_NAME;
  let opened: Promise<StorageBackend> | null = null;
  const memory = (reason: string): StorageBackend => {
    console.warn(`Dobramundo: ${reason}; os pilotos ficarão só na memória e serão perdidos ao fechar a página.`);
    return new MemoryBackend();
  };
  return () => {
    if (opened !== null) return opened;
    if (factory === null || factory === undefined) {
      opened = Promise.resolve(memory("IndexedDB indisponível"));
    } else {
      opened = IndexedDbBackend.open(factory, name).then(
        (backend): StorageBackend => backend,
        (error: unknown) => memory(`não foi possível abrir o IndexedDB (${String(error)})`),
      );
    }
    return opened;
  };
}

/** Perfis no IndexedDB; se ele não existir ou não abrir (modo privado), cai para a memória com aviso no console. */
export class IndexedDbProfileRepository extends BackedProfileRepository {
  private readonly opener: () => Promise<StorageBackend>;

  constructor(options: IndexedDbOptions = {}) {
    const opener = makeOpener(options);
    super(opener);
    this.opener = opener;
  }

  /** true se os perfis estão realmente no IndexedDB (false = memória, sem persistência). */
  async isPersistent(): Promise<boolean> {
    return (await this.opener()) instanceof IndexedDbBackend;
  }
}
