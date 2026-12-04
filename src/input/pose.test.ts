import { describe, expect, it } from "vitest";
import { AxisMapper, BodyControl, HEAD_MIN_VISIBILITY, SEGMENTS, median, segmentPoint, shape } from "./pose";
import { CAL_READINGS, FakeSource, calibrated, landmarks } from "./poseTestHelpers";

const keys = Object.keys(SEGMENTS).sort();

function segment(key: string) {
  const found = SEGMENTS[key];
  if (found === undefined) throw new Error(key);
  return found;
}

describe("segmentos (tests/test_controle.py)", () => {
  it.each(keys)("%s vira um ponto", (key) => {
    const seg = segment(key);
    const points = Object.fromEntries(seg.landmarks.map((i) => [i, [0.4, 0.6] as [number, number]]));
    const point = segmentPoint(landmarks(points), seg);
    expect(point?.[0]).toBeCloseTo(0.4, 9);
    expect(point?.[1]).toBeCloseTo(0.6, 9);
    expect(segmentPoint(landmarks(points, 0.1), seg)).toBeNull();
  });

  it("os seis segmentos do Python, com os mesmos alcances", () => {
    expect(keys).toEqual(["cabeca", "mao_direita", "mao_esquerda", "pes", "tronco_pe", "tronco_sentado"]);
    expect(segment("cabeca")).toMatchObject({ rangeX: 0.045, rangeY: 0.035, dead: 0.008, minPoints: 2 });
    expect(segment("mao_direita")).toMatchObject({ landmarks: [16, 18, 20], minPoints: 1, rangeX: 0.1 });
    expect(segment("tronco_pe").landmarks).toEqual([11, 12, 23, 24]);
  });

  it("o tronco precisa de dois pontos", () => {
    expect(segmentPoint(landmarks({ 11: [0.5, 0.5] }), segment("tronco_pe"))).toBeNull();
  });

  it("sem pontos, não há ponto", () => {
    expect(segmentPoint(null, segment("pes"))).toBeNull();
    expect(segmentPoint([], segment("pes"))).toBeNull();
  });

  it("a cabeça usa o nariz e, sem ele, a média das orelhas", () => {
    const head = segment("cabeca");
    expect(segmentPoint(landmarks({ 0: [0.3, 0.3], 7: [0.1, 0.1] }), head)).toEqual([0.3, 0.3]);
    const noNose = landmarks({ 7: [0.4, 0.5], 8: [0.6, 0.5] });
    const point = segmentPoint(noNose, head);
    expect(point?.[0]).toBeCloseTo(0.5, 9);
    expect(point?.[1]).toBeCloseTo(0.5, 9);
    const faint = landmarks({ 0: [0.3, 0.3] }, HEAD_MIN_VISIBILITY - 0.01);
    expect(segmentPoint(faint, head)).toBeNull();
  });
});

describe("AxisMapper (tests/test_controle.py e test_foco_e_controle.py)", () => {
  it("a calibração usa a mediana", () => {
    const mapper = new AxisMapper(segment("cabeca"));
    for (let i = 0; i < CAL_READINGS; i++) mapper.feed(i === 3 ? [0.9, 0.9] : [0.5, 0.4]);
    expect(mapper.base).toEqual([0.5, 0.4]);
    expect(mapper.progress).toBe(1);
  });

  it("eixos com zona morta e saturação", () => {
    const mapper = calibrated();
    mapper.feed([0.505, 0.5]);
    expect(mapper.axes()).toEqual([0, 0]);
    for (let i = 0; i < 40; i++) mapper.feed([0.7, 0.3]); // direita e para cima (y da imagem diminui)
    const [ax, ay] = mapper.axes();
    expect(ax).toBeCloseTo(1, 3);
    expect(ay).toBeCloseTo(1, 3);
  });

  it("a sensibilidade reduz o movimento necessário", () => {
    const low = calibrated();
    const high = calibrated();
    high.sensitivity = 2;
    for (const mapper of [low, high]) for (let i = 0; i < 40; i++) mapper.feed([0.53, 0.5]);
    expect(high.axes()[0]).toBeGreaterThan(low.axes()[0]);
  });

  it("a calibração espera dois segundos reais", () => {
    const mapper = new AxisMapper(segment("tronco_pe"));
    for (let i = 0; i < 30; i++) mapper.feed([0.5, 0.5], 0.02); // câmera rápida: 30 leituras em 0,6 s
    expect(mapper.calibrated).toBe(false);
    for (let i = 0; i < 80; i++) mapper.feed([0.5, 0.5], 0.02);
    expect(mapper.calibrated).toBe(true);
  });

  it("inverter subir e descer", () => {
    const mapper = calibrated();
    mapper.invertY = true;
    for (let i = 0; i < 40; i++) mapper.feed([0.5, 0.3]);
    expect(mapper.axes()[1]).toBeLessThan(-0.9);
  });

  it("inverter esquerda e direita", () => {
    const mapper = calibrated();
    mapper.invertX = true;
    for (let i = 0; i < 40; i++) mapper.feed([0.7, 0.5]);
    expect(mapper.axes()[0]).toBeLessThan(-0.9);
  });

  it("os eixos ficam onde estavam quando o ponto some (controle por posição)", () => {
    const mapper = calibrated();
    mapper.holdWhenLost = true;
    for (let i = 0; i < 40; i++) mapper.feed([0.7, 0.3]);
    const before = mapper.axes();
    expect(before[0]).toBeGreaterThan(0.9);
    expect(before[1]).toBeGreaterThan(0.9);
    for (let i = 0; i < 20; i++) mapper.feed(null);
    expect(mapper.axes()).toEqual(before);
  });

  it("os eixos voltam ao centro quando o ponto some, sem manter", () => {
    const mapper = calibrated();
    mapper.holdWhenLost = false;
    for (let i = 0; i < 40; i++) mapper.feed([0.7, 0.3]);
    const before = mapper.axes();
    for (let i = 0; i < 20; i++) mapper.feed(null);
    const after = mapper.axes();
    expect(Math.abs(after[0])).toBeLessThan(0.1 * before[0]);
    expect(Math.abs(after[1])).toBeLessThan(0.1 * before[1]);
  });

  it("um segmento em movimento não vira o repouso: a calibração recomeça", () => {
    const mapper = new AxisMapper(segment("pes"));
    for (let i = 0; i < 16; i++) mapper.feed([0.3 + 0.4 * (i / 16), 0.5], 0.125);
    expect(mapper.calibrated).toBe(false);
    expect(mapper.samples).toEqual([]);
  });

  it("antes de calibrar, os eixos são zero", () => {
    const mapper = new AxisMapper(segment("pes"));
    mapper.feed([0.9, 0.9]);
    expect(mapper.axes()).toEqual([0, 0]);
  });

  it("o extremo confortável por direção vale o eixo máximo", () => {
    const mapper = calibrated("mao_direita");
    expect(mapper.setComfortableExtent("right", [[0.6, 0.5]])).toBe(false);
    const points: [number, number][] = [
      [0.55, 0.5],
      [0.56, 0.5],
      [0.54, 0.5],
    ];
    expect(mapper.setComfortableExtent("right", points)).toBe(true);
    for (let i = 0; i < 40; i++) mapper.feed([0.55, 0.5]);
    expect(mapper.axes()[0]).toBeCloseTo(1, 2);
  });

  it("shape e median", () => {
    expect(shape(0.01, 0.02, 0.1)).toBe(0);
    expect(shape(-0.2, 0.02, 0.1)).toBe(-1);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
  });
});

describe("BodyControl", () => {
  it("ignora leituras repetidas", () => {
    const source = new FakeSource();
    const body = new BodyControl(source, segment("mao_esquerda"));
    source.show(landmarks({ 15: [0.5, 0.5] }));
    body.poll(0.03);
    body.poll(0.03);
    expect(body.mapper.samples).toHaveLength(1);
  });

  it("uma leitura velha demais não conta como visível", () => {
    let now = 100;
    const source = new FakeSource();
    source.snapshot = () => ({ seq: source.seq, landmarks: source.points, capturedAt: 100 });
    const body = new BodyControl(source, segment("mao_direita"), 1, 1, false, false, () => now);
    source.show(landmarks({ 16: [0.5, 0.5] }));
    body.poll(1 / 30);
    expect(body.visible).toBe(true);
    now = 100.5;
    body.poll(1 / 30);
    expect(body.visible).toBe(false);
  });

  it("a ausência longa apaga o repouso (recalibra sozinho)", () => {
    const source = new FakeSource();
    const body = new BodyControl(source, segment("mao_direita"));
    body.recenterAfter = 3;
    for (let i = 0; i < CAL_READINGS; i++) {
      source.show(landmarks({ 16: [0.5, 0.5] }));
      body.poll(1 / 30);
    }
    expect(body.calibrated).toBe(true);
    for (let i = 0; i < 80; i++) {
      source.show(landmarks({}));
      body.poll(1 / 30);
    }
    expect(body.missingTime).toBeGreaterThanOrEqual(2.5);
    expect(body.calibrated).toBe(true); // ainda não passou de 3 s
    for (let i = 0; i < 20; i++) {
      source.show(landmarks({}));
      body.poll(1 / 30);
    }
    expect(body.calibrated).toBe(false);
  });

  it("sem o nariz, a cabeça compensa a troca de âncora pelas orelhas", () => {
    const source = new FakeSource();
    const body = new BodyControl(source, segment("cabeca"));
    const withNose = landmarks({ 0: [0.5, 0.5], 7: [0.45, 0.5], 8: [0.55, 0.5] });
    expect(body.locate(withNose)).toEqual([0.5, 0.5]);
    // virou de lado: o nariz some e as orelhas se deslocam; o ponto estimado segue o nariz de antes
    const noNose = landmarks({ 7: [0.5, 0.52], 8: [0.6, 0.52] });
    const point = body.locate(noNose);
    expect(point?.[0]).toBeCloseTo(0.55, 9);
    expect(point?.[1]).toBeCloseTo(0.52, 9);
  });
});
