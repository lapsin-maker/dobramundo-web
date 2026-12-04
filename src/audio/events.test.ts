import { describe, expect, it } from "vitest";
import { ALL_SOUNDS, MUSIC_VILA, SCREEN_SFX, musicFor, sfxForEvent } from "./events";

describe("sfxForEvent", () => {
  it("coleta por tipo de resíduo", () => {
    expect(sfxForEvent("collect", "papel")).toBe("sfx_coleta_papel");
    expect(sfxForEvent("collect", "plastico")).toBe("sfx_coleta_plastico");
    expect(sfxForEvent("collect", "metal")).toBe("sfx_coleta_metal");
    expect(sfxForEvent("collect", "vidro")).toBe("sfx_coleta_vidro");
  });

  it("coleta de tipo desconhecido cai em papel, como no Python", () => {
    expect(sfxForEvent("collect", "organico")).toBe("sfx_coleta_papel");
    expect(sfxForEvent("collect", null)).toBe("sfx_coleta_papel");
    expect(sfxForEvent("collect", 3)).toBe("sfx_coleta_papel");
  });

  it("eventos com som", () => {
    const table: [string, string][] = [
      ["powerup", "sfx_powerup"],
      ["shield_end", "sfx_escudo_fim"],
      ["hit", "sfx_colisao"],
      ["stage", "sfx_estagio"],
      ["star", "sfx_estrela"],
      ["mission", "sfx_compra"],
      ["complete", "sfx_fim_fase"],
      ["game_over", "sfx_game_over"],
      ["foco", "sfx_desvio_alerta"],
      ["foco_ok", "sfx_desvio_ok"],
      ["foco_quase", "sfx_desvio_quase"],
    ];
    for (const [name, sfx] of table) expect(sfxForEvent(name, null)).toBe(sfx);
  });

  it("eventos só visuais não têm som", () => {
    for (const name of ["lesson", "mission_expired", "session_end", "exploration_continue", "inexistente"]) {
      expect(sfxForEvent(name, null)).toBeNull();
    }
  });

  it("todo efeito mapeado existe entre os arquivos", () => {
    const names = ["collect:papel", "collect:vidro", "powerup", "hit", "foco", "star", "game_over"];
    for (const n of names) {
      const [event, data] = n.split(":");
      const sfx = sfxForEvent(event ?? "", data ?? null);
      expect(ALL_SOUNDS).toContain(sfx);
    }
    for (const sfx of Object.values(SCREEN_SFX)) expect(ALL_SOUNDS).toContain(sfx);
    expect(ALL_SOUNDS).toHaveLength(25);
  });
});

describe("musicFor", () => {
  it("trilha por bioma e estágio", () => {
    expect(musicFor("amazonia", 0)).toBe("musica_amazonia_1");
    expect(musicFor("amazonia", 2)).toBe("musica_amazonia_3");
    expect(musicFor("caatinga", 1)).toBe("musica_caatinga_2");
  });

  it("limita o estágio a 0..2", () => {
    expect(musicFor("caatinga", 5)).toBe("musica_caatinga_3");
    expect(musicFor("caatinga", -1)).toBe("musica_caatinga_1");
    expect(musicFor("caatinga", Number.NaN)).toBe("musica_caatinga_1");
    expect(musicFor("amazonia", 1.9)).toBe("musica_amazonia_2");
  });

  it("bioma sem trilha própria ou ausente usa a vila", () => {
    expect(musicFor("cerrado", 1)).toBe(MUSIC_VILA);
    expect(musicFor(null, 0)).toBe(MUSIC_VILA);
    expect(musicFor(undefined, 0)).toBe(MUSIC_VILA);
    expect(ALL_SOUNDS).toContain(MUSIC_VILA);
  });

  it("todas as trilhas geradas existem", () => {
    for (const b of ["amazonia", "caatinga"]) for (let s = 0; s < 3; s++) expect(ALL_SOUNDS).toContain(musicFor(b, s));
  });
});
