import { describe, expect, it } from "vitest";
import { nextEntryScreen } from "./flow";

describe("primeira vez de um piloto", () => {
  const profile = { consentimento: false, pilotoMontado: false, aberturaVista: false };

  it("segue aviso, piloto, abertura e vila", () => {
    expect(nextEntryScreen(profile)).toBe("aviso");
    profile.consentimento = true;
    expect(nextEntryScreen(profile)).toBe("piloto");
    profile.pilotoMontado = true;
    expect(nextEntryScreen(profile)).toBe("abertura");
    profile.aberturaVista = true;
    expect(nextEntryScreen(profile)).toBe("vila");
  });

  it("piloto antigo vai direto à vila", () => {
    expect(nextEntryScreen({ consentimento: true, pilotoMontado: true, aberturaVista: true })).toBe("vila");
  });
});
