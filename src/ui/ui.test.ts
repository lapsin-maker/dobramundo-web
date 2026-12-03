import { describe, expect, it } from "vitest";
import { BIOMES } from "../content";
import type { Biome } from "../content";
import { FlightRun, Mission } from "../rules";
import { BannerList, bannerFor, departureBanner } from "./banners";
import { formatScore, hudModel } from "./hud";
import { formatDuration, resultModel, resultTitle } from "./result";

function advanceSeconds(run: FlightRun, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) run.update(1 / 60, 0, 0);
}

const amazonia = BIOMES["amazonia"] as Biome;
const ctx = { biome: amazonia, parts: {} };

describe("banners por evento", () => {
  it("lição, estágio e conclusão usam os textos do Python", () => {
    expect(bannerFor("lesson", "waste", ctx)).toMatchObject({
      title: "Pegue os resíduos!",
      subtitle: "Cada um ajuda a transformar a cidade.",
    });
    expect(bannerFor("lesson", "inexistente", ctx)).toBeNull();
    expect(bannerFor("stage", 1, ctx)).toMatchObject({
      title: "Despertar ecológico",
      subtitle: "A natureza volta a aparecer entre os prédios.",
    });
    expect(bannerFor("complete", 3, ctx)?.title).toBe("Manaus solarpunk!");
  });

  it("estrela 1 e 3 mostram o número; a 2ª sem as peças avisa o que instalar", () => {
    expect(bannerFor("star", 1, ctx)).toMatchObject({ title: "Estrela 1!", stars: 1 });
    expect(bannerFor("star", 3, ctx)).toMatchObject({ title: "Estrela 3!", stars: 3 });
    const faltando = bannerFor("star", 2, { biome: { ...amazonia, requiredParts: { cauda: 1 } }, parts: {} });
    expect(faltando?.title).toBe("2 estrelas!");
    expect(faltando?.subtitle).toContain("Para a 3ª estrela aqui, instale:");
    const completo = bannerFor("star", 2, { biome: { ...amazonia, requiredParts: { cauda: 1 } }, parts: { cauda: 1 } });
    expect(completo?.title).toBe("Estrela 2!");
  });

  it("meta cumprida mostra o texto da meta com o alvo completo", () => {
    const banner = bannerFor("mission", new Mission("desviar", 3), ctx);
    expect(banner).toMatchObject({ title: "Meta cumprida!", subtitle: "Desvie de 3 obstáculos (3/3)" });
  });

  it("avisos calmos e eventos sem banner", () => {
    expect(bannerFor("mission_expired", null, ctx)?.tone).toBe("calmo");
    expect(bannerFor("session_end", 120, ctx)?.title).toBe("Tempo combinado");
    expect(bannerFor("exploration_continue", 1, ctx)?.title).toBe("Vamos continuar");
    for (const name of ["hit", "collect", "powerup", "game_over", "foco", "foco_ok", "shield_end"]) {
      expect(bannerFor(name, null, ctx)).toBeNull();
    }
  });

  it("decolagem mostra cidade e bioma", () => {
    expect(departureBanner(amazonia)).toMatchObject({ title: "Manaus — Amazônia" });
  });

  it("a lista limita, expira e limpa", () => {
    const list = new BannerList(2);
    list.push(departureBanner(amazonia));
    list.push(bannerFor("star", 1, ctx) ?? departureBanner(amazonia));
    list.push(bannerFor("stage", 1, ctx) ?? departureBanner(amazonia));
    expect(list.items).toHaveLength(2);
    expect(list.items[0]?.title).toBe("Estrela 1!");
    expect(list.tick(2.3)).toBe(true);
    expect(list.items.map((b) => b.title)).toEqual(["Despertar ecológico"]);
    list.clear();
    expect(list.items).toHaveLength(0);
  });
});

describe("modelo do HUD", () => {
  it("voo recém-criado: vidas cheias, cidade em 0, marcas em 1/3, 2/3 e 100%", () => {
    const run = new FlightRun(amazonia, "normal", { seed: 7, intro: true });
    const hud = hudModel(run);
    expect(hud.lives).toBe(run.maxLives);
    expect(hud.livesLabel).toBe(`Vidas: ${run.maxLives} de ${run.maxLives}`);
    expect(hud.percent).toBeGreaterThanOrEqual(0);
    expect(hud.marks.map((m) => Math.round(m.at))).toEqual([33, 67, 100]);
    expect(hud.marks.every((m) => !m.earned)).toBe(true);
    expect(hud.comboText).toBeNull();
    expect(hud.focus).toBeNull();
    expect(hud.stageName).toBe("Cidade industrial");
  });

  it("avança com o voo e as marcas acompanham as estrelas", () => {
    const run = new FlightRun(amazonia, "normal", { seed: 7, intro: true });
    const antes = hudModel(run).percent;
    advanceSeconds(run, 10);
    expect(hudModel(run).percent).toBeGreaterThan(antes);
    run.stars = 2;
    expect(hudModel(run).marks.map((m) => m.earned)).toEqual([true, true, false]);
  });

  it("combo só aparece no Difícil e acima de 1", () => {
    const base = new FlightRun(amazonia, "dificil", { seed: 1 });
    expect(hudModel(base).comboText).toBeNull();
    base.combo = 3;
    expect(hudModel(base).comboText).toBe("Combo x3");
    const normal = new FlightRun(amazonia, "normal", { seed: 1 });
    normal.combo = 3;
    expect(hudModel(normal).comboText).toBeNull();
  });

  it("mostra a meta atual com o progresso e o momento de foco", () => {
    const run = new FlightRun(amazonia, "normal", { seed: 1 });
    run.missions.current = new Mission("coletar", 2, "papel");
    run.missions.progress = 1;
    expect(hudModel(run).mission).toBe("Colete 2 de papel (1/2)");
    run.focus.state = "pending";
    run.focus.direction = "left";
    expect(hudModel(run).focus).toMatchObject({ text: "PARA A ESQUERDA!", state: "pending" });
    run.focus.state = "success";
    expect(hudModel(run).focus?.text).toBe("Boa!");
    run.focus.state = "miss";
    expect(hudModel(run).focus?.text).toBe("Quase!");
  });

  it("limita vidas e porcentagem", () => {
    const run = new FlightRun(amazonia, "normal", { seed: 1 });
    run.lives = -2;
    expect(hudModel(run).lives).toBe(0);
    expect(formatScore(1234)).toBe(`1.234 pontos`);
    expect(formatScore(-5)).toBe("0 pontos");
  });
});

describe("tela de resultado", () => {
  it("formata a duração", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(75.4)).toBe("1:15");
  });

  it("escolhe o título como no Python", () => {
    const base = { complete: false, gameOver: false, timeout: false, interrupted: false, biome: { city: "Manaus" } };
    expect(resultTitle({ ...base, complete: true })).toBe("Manaus floresceu!");
    expect(resultTitle({ ...base, gameOver: true })).toBe("Seu avião precisa de reparos");
    expect(resultTitle({ ...base, timeout: true })).toBe("Tempo combinado: voo terminado");
    expect(resultTitle({ ...base, interrupted: true })).toBe("Voo encerrado por agora");
    expect(resultTitle(base)).toBe("Bom voo!");
  });

  it("monta o modelo com recursos por tipo e estrelas do voo", () => {
    const run = new FlightRun(amazonia, "normal", { seed: 7, intro: true });
    run.resources["papel"] = 8;
    run.resources["vidro"] = 4;
    run.score = 1200;
    run.stars = 2;
    run.world.restoration = 70.4;
    run.gameOver = true;
    const model = resultModel(run);
    expect(model.stars).toBe(2);
    expect(model.mood).toBe("calmo");
    expect(model.title).toBe("Seu avião precisa de reparos");
    expect(model.restorationText).toBe("Cidade transformada 70%");
    expect(model.scoreText).toBe("+1.200 pontos");
    expect(model.cells.map((c) => [c.key, c.amount])).toEqual([
      ["papel", 8],
      ["plastico", 0],
      ["metal", 0],
      ["vidro", 4],
    ]);
    expect(model.details[0]).toMatch(/^Tempo de voo \d+:\d\d$/);
  });
});
