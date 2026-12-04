// Porta os casos de test_progress.py, test_profile_versions_lock.py e do normalize() do Python.

import { describe, expect, it } from "vitest";
import { STAR_THRESHOLDS, WASTE_KEYS } from "../content";
import type { SettlementProfile } from "../rules/settlement";
import {
  FutureProfileError,
  ProfileError,
  SCHEMA_VERSION,
  createProfile,
  migrateProfile,
  normalizeProfile,
  ownedPatterns,
  planeColor,
  planePattern,
  profileFromJson,
  profileToJson,
  record,
  totalStars,
  unlocked,
} from "./profile";
import type { Profile } from "./profile";

/** Quebra o tipo de propósito para simular dados editados à mão. */
function dirty(patch: Record<string, unknown>): Profile {
  return { ...createProfile(), ...patch } as unknown as Profile;
}

describe("modelo", () => {
  it("o perfil completo serve ao assentamento do voo", () => {
    const settlement: SettlementProfile = createProfile();
    expect(settlement.voos).toBe(0);
  });

  it("padrões do Python", () => {
    const p = createProfile();
    expect(p.versao).toBe(SCHEMA_VERSION);
    expect(Object.keys(p.recursos)).toEqual([...WASTE_KEYS]);
    expect(p.opcoes.volumeGeral).toBe(0.8);
    expect(p.opcoes.permanencia).toBe(2.0);
    expect(p.aviao).toBe("dart");
  });

  it("consultas", () => {
    const p = createProfile();
    p.padroesComprados = ["kraft"];
    p.cores["crane"] = "azul";
    p.estrelas = { amazonia: 2, caatinga: 1 };
    p.recordes["amazonia:normal"] = 40;
    expect(ownedPatterns(p).has("kraft")).toBe(true);
    expect(ownedPatterns(p).has("liso")).toBe(true);
    expect(planeColor(p, "crane")).toBe("azul");
    expect(planeColor(p, "dart")).toBe("original");
    expect(planePattern(p, "dart")).toBe("liso");
    expect(record(p, "amazonia", "normal")).toBe(40);
    expect(record(p, "amazonia", "dificil")).toBe(0);
    expect(totalStars(p)).toBe(3);
  });

  it("biomas implementados estão abertos desde o início", () => {
    expect(unlocked("amazonia") && unlocked("caatinga")).toBe(true);
    expect(unlocked("pantanal")).toBe(false);
  });
});

describe("normalizeProfile e leitura tolerante", () => {
  it("perfil inválido vira padrão (test_perfil_corrompido_ou_invalido_vira_padrao)", () => {
    const loaded = profileFromJson({
      modo: "turbo",
      aviao: "foguete",
      estrelas: { amazonia: 9 },
      vila: ["horta", "nada"],
      opcoes: { volume_geral: 5 },
    });
    expect(loaded.modo).toBe("normal");
    expect(loaded.aviao).toBe("dart");
    expect(loaded.estrelas).toEqual({ amazonia: 3 });
    expect(loaded.vila).toEqual(["horta"]);
    expect(loaded.opcoes.volumeGeral).toBe(1.0);
  });

  it("limita e filtra cada campo", () => {
    const n = normalizeProfile(
      dirty({
        transformacaoCidades: { amazonia: 150, caatinga: -4, pantanal: 50, x: "a" },
        controle: "joelho",
        estrelas: { amazonia: 2, caatinga: 0, pantanal: 3 },
        recursos: { papel: -5, metal: "7" },
        pontos: -9,
        padroesComprados: ["kraft", "inexistente", "kraft"],
        pedidosVila: { horta: "concluida", ponto_troca: "feito", nada: "solicitada" },
        pecas: { asas: 99 },
        cores: { dart: "azul", nave: "azul", crane: "invisivel" },
        padroes: { dart: "inexistente" },
        voosFase: { amazonia: -3, caatinga: 4.9, pantanal: 1 },
        historico: [{ a: 1, b: "x", c: true, d: null, e: [1] }, 7, "texto"],
      }),
    );
    expect(n.transformacaoCidades).toEqual({ amazonia: 100, caatinga: 0 });
    expect(n.controle).toBe("teclado");
    expect(n.estrelas).toEqual({ amazonia: 2 });
    expect(n.recursos["papel"]).toBe(0);
    expect(n.recursos["metal"]).toBe(7);
    expect(n.pontos).toBe(0);
    expect(n.padroesComprados).toEqual(["kraft"]);
    expect(n.pedidosVila).toEqual({ horta: "concluida" });
    expect(Object.values(n.pecas).every((v) => v >= 0 && v <= 2)).toBe(true);
    expect(n.cores).toEqual({ dart: "azul" });
    expect(n.padroes).toEqual({});
    expect(n.voosFase).toEqual({ amazonia: 0, caatinga: 4 });
    expect(n.historico).toEqual([{ a: 1, b: "x" }]);
  });

  it("histórico guarda só os últimos voos", () => {
    const historico = Array.from({ length: 100 }, (_, i) => ({ n: i }));
    const n = normalizeProfile(dirty({ historico }));
    expect(n.historico).toHaveLength(60);
    expect(n.historico[0]).toEqual({ n: 40 });
  });

  it("não altera o original", () => {
    const p = dirty({ pontos: -1 });
    normalizeProfile(p);
    expect(p.pontos).toBe(-1);
  });

  it("limites das opções", () => {
    const loaded = profileFromJson({
      opcoes: {
        superficie: "teto",
        rotacao: 45,
        alvo_frente: 2,
        permanencia: 0,
        permanencia_editor: 9,
        escala_contraste: 3,
        sensibilidade: 10,
        limite_voo_s: 100,
        semente_desafio: -1,
        chao_pontos: [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
      },
    });
    const o = loaded.opcoes;
    expect(o.superficie).toBe("monitor");
    expect(o.rotacao).toBe(0);
    expect(o.alvoFrente).toBe(0.35);
    expect(o.permanencia).toBe(1.0);
    expect(o.permanenciaEditor).toBe(5.0);
    expect(o.escalaContraste).toBe(1.6);
    expect(o.sensibilidade).toBe(2.0);
    expect(o.limiteVooS).toBe(0);
    expect(o.sementeDesafio).toBe(0);
    expect(o.chaoPontos).toEqual([]);
  });

  it("aceita valores válidos e pontos de calibração", () => {
    const pts = [
      [0.1, 0.1],
      [0.9, 0.1],
      [0.9, 0.9],
      [0.1, 0.9],
    ];
    const o = profileFromJson({
      opcoes: { limite_voo_s: 180, semente_desafio: 0xffffffff, rotacao: 270, chao_pontos: pts, modo_exploracao: true },
    }).opcoes;
    expect(o.limiteVooS).toBe(180);
    expect(o.sementeDesafio).toBe(0xffffffff);
    expect(o.rotacao).toBe(270);
    expect(o.chaoPontos).toEqual(pts);
    expect(o.modoExploracao).toBe(true);
    const fora = [
      [0, 2],
      [0, 0],
      [0, 0],
      [0, 0],
    ];
    expect(profileFromJson({ opcoes: { chao_pontos: fora } }).opcoes.chaoPontos).toEqual([]);
  });

  it("booleanos de texto e tipos errados", () => {
    const p = profileFromJson({
      consentimento: "false",
      piloto_montado: "sim",
      pontos: "120",
      voos: "abc",
      aviao: 5,
      opcoes: {
        alto_contraste: "não",
        silencio: 1,
        modo_exploracao: "true",
        assistencia_previsivel: 1,
        volume_musica: "0.25",
      },
    });
    expect(p.consentimento).toBe(false);
    expect(p.pilotoMontado).toBe(true);
    expect(p.pontos).toBe(120);
    expect(p.voos).toBe(0);
    expect(p.aviao).toBe("dart");
    expect(p.opcoes.altoContraste).toBe(false);
    expect(p.opcoes.silencio).toBe(true);
    expect(p.opcoes.modoExploracao).toBe(false);
    expect(p.opcoes.assistenciaPrevisivel).toBe(false);
    expect(p.opcoes.volumeMusica).toBe(0.25);
  });

  it("opcoes novas migram (test_opcoes_novas_migram_e_persistem)", () => {
    const old = profileFromJson({ opcoes: { alto_contraste: true } });
    expect(old.opcoes.altoContraste).toBe(true);
    expect(old.opcoes.reduzirMovimento).toBe(false);
    expect(old.opcoes.aberturaAutomatica).toBe(false);
    old.opcoes.reduzirMovimento = true;
    old.opcoes.aberturaAutomatica = true;
    const loaded = profileFromJson(profileToJson(old));
    expect(loaded.opcoes.reduzirMovimento && loaded.opcoes.aberturaAutomatica).toBe(true);
  });

  it("'girar' dos perfis até a 1.2 vira rotação de 180 graus", () => {
    expect(profileFromJson({ opcoes: { girar: true } }).opcoes.rotacao).toBe(180);
    expect(profileFromJson({ opcoes: { girar: true, rotacao: 90 } }).opcoes.rotacao).toBe(90);
  });

  it("lança só para o que não é objeto de perfil", () => {
    for (const bad of [null, 5, "x", [1, 2]]) {
      expect(() => profileFromJson(bad)).toThrow(ProfileError);
    }
    expect(() => profileFromJson([])).toThrow(/objeto JSON/);
    expect(() => profileFromJson({ versao: 0 })).toThrow(/Versão de perfil inválida/);
    expect(() => profileFromJson({ versao: "2" })).toThrow(ProfileError);
  });
});

describe("migrações", () => {
  it("versão futura é recusada e preservada (test_future_profile_is_preserved)", () => {
    const raw = { versao: 999, future: { important: true } };
    expect(() => profileFromJson(raw)).toThrow(FutureProfileError);
    expect(() => profileFromJson(raw)).toThrow(/mais nova/);
  });

  it("migração idempotente e que preserva escolhas antigas", () => {
    const old = { versao: 1, voos: 4, opcoes: { assistencia_previsivel: false } };
    const migrated = migrateProfile(old);
    expect(migrated).toEqual(migrateProfile(migrated));
    expect(old.versao).toBe(1);
    const profile = profileFromJson(migrated);
    expect(profile.apoioEscolhido).toBe(true);
    expect(profile.opcoes.assistenciaPrevisivel).toBe(false);
  });

  it("recupera o progresso registrado sem inventar conclusão", () => {
    const old = {
      versao: 1,
      estrelas: { amazonia: 2, caatinga: 1 },
      historico: [
        { fase: "amazonia", transformacao: 88.4 },
        { fase: "caatinga", transformacao: 42 },
        { fase: "amazonia", transformacao: Number.NaN },
        { fase: "desconhecida", transformacao: 100 },
      ],
    };
    const migrated = migrateProfile(old);
    expect(migrated["transformacao_cidades"]).toEqual({ amazonia: 88.4, caatinga: 42 });
    expect(migrateProfile(migrated)).toEqual(migrated);
    expect("transformacao_cidades" in old).toBe(false);
  });

  it("só o estágio provado pelas estrelas antigas quando não há histórico", () => {
    const p = profileFromJson({ versao: 1, estrelas: { amazonia: 3, caatinga: 2 } });
    expect(p.transformacaoCidades).toEqual({ amazonia: 100, caatinga: STAR_THRESHOLDS[1] });
  });

  it("não sobrescreve transformacao_cidades já presente nem apoio_escolhido", () => {
    const p = profileFromJson({ versao: 1, voos: 3, transformacao_cidades: { amazonia: 10 }, apoio_escolhido: false });
    expect(p.transformacaoCidades).toEqual({ amazonia: 10 });
    expect(p.apoioEscolhido).toBe(false);
  });
});

describe("JSON no formato do Python", () => {
  it("usa chaves snake_case como o asdict", () => {
    const json = profileToJson(createProfile());
    expect(Object.keys(json)).toContain("transformacao_cidades");
    expect(Object.keys(json)).toContain("padroes_comprados");
    expect(Object.keys(json)).toContain("pedidos_vila");
    expect(Object.keys(json)).toContain("voos_fase");
    expect(Object.keys(json)).not.toContain("voosFase");
    const opcoes = json["opcoes"] as Record<string, unknown>;
    expect(opcoes).toHaveProperty("alto_contraste", false);
    expect(opcoes).toHaveProperty("volume_geral", 0.8);
    expect(opcoes).toHaveProperty("limite_voo_s", 0);
  });

  it("ida e volta preserva tudo", () => {
    const p = createProfile();
    p.recursos["metal"] = 7;
    p.vila = ["horta"];
    p.estrelas = { amazonia: 2 };
    p.opcoes.altoContraste = true;
    p.consentimento = true;
    p.consentimentoEm = "2026-11-01T10:00:00";
    p.padroesComprados = ["kraft"];
    p.historico = [{ fase: "amazonia", pontos: 10, data: "2026-11-01T10:00:00" }];
    p.piloto["cor_cabelo"] = "azul";
    p.opcoes.chaoPontos = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const back = profileFromJson(JSON.parse(JSON.stringify(profileToJson(p))));
    expect(back).toEqual(p);
  });

  it("importa um save exportado pela versão Python", () => {
    // Forma do asdict() do Python (versão 2), com alguns valores jogados.
    const python = {
      versao: 2,
      consentimento: true,
      consentimento_em: "2026-10-20T09:15:00",
      abertura_vista: true,
      piloto_montado: true,
      tutorial_visto: false,
      modo: "dificil",
      controle: "tronco_pe",
      transformacao_cidades: { amazonia: 71.5 },
      apoio_escolhido: true,
      estrelas: { amazonia: 2 },
      recordes: { "amazonia:dificil": 820 },
      recursos: { papel: 3, plastico: 1, metal: 7, vidro: 0 },
      pontos: 540,
      padroes_comprados: ["kraft"],
      vila: ["horta"],
      pedidos_vila: { horta: "concluida" },
      pecas: {},
      aviao: "crane",
      cores: { crane: "azul" },
      padroes: { crane: "kraft" },
      piloto: { acessorio: "coroa", cabelo: "trancas" },
      voos: 5,
      voos_fase: { amazonia: 5 },
      historico: [{ fase: "amazonia", pontos: 300, controle: "tronco_pe" }],
      opcoes: {
        volume_geral: 0.5,
        alto_contraste: true,
        rotacao: 180,
        chao_pontos: [],
        limite_voo_s: 120,
        semente_desafio: 4242,
      },
    };
    const p = profileFromJson(python);
    expect(p.modo).toBe("dificil");
    expect(p.controle).toBe("tronco_pe");
    expect(p.transformacaoCidades).toEqual({ amazonia: 71.5 });
    expect(p.recordes).toEqual({ "amazonia:dificil": 820 });
    expect(p.recursos["metal"]).toBe(7);
    expect(p.aviao).toBe("crane");
    expect(p.piloto["acessorio"]).toBe("coroa");
    expect(p.opcoes).toMatchObject({
      volumeGeral: 0.5,
      altoContraste: true,
      rotacao: 180,
      limiteVooS: 120,
      sementeDesafio: 4242,
    });
    // E de volta: o Python lê as mesmas chaves.
    const out = profileToJson(p);
    for (const key of Object.keys(python)) expect(out).toHaveProperty(key);
    expect(out["pontos"]).toBe(540);
    expect((out["opcoes"] as Record<string, unknown>)["rotacao"]).toBe(180);
  });
});
