import { describe, expect, it } from "vitest";
import { numberReadings, ungroundedNumbers } from "./number-guard";

describe("numberReadings", () => {
  it("reads pt-PT and plain notations", () => {
    expect(numberReadings("1.234,50")).toEqual([1234.5]);
    expect(numberReadings("12,5")).toEqual([12.5]);
    expect(numberReadings("1.234")).toEqual([1234, 1.234]);
    expect(numberReadings("1 234")).toEqual([1234]);
    expect(numberReadings("42")).toEqual([42]);
    expect(numberReadings("-3.5")).toEqual([-3.5]);
  });
});

describe("ungroundedNumbers", () => {
  const sources = [{ linhas: [{ total: 1234.5, n: 17 }, { mes: "2026-05", valor: "37.25" }] }, "Quantos nos últimos 6 meses?"];

  it("accepts numbers that come from the data or the question", () => {
    expect(ungroundedNumbers("Recebeste 1.234,50 € de 17 atletas; em maio 37,25 € (últimos 6 meses).", sources)).toEqual([]);
  });

  it("flags numbers the model made up", () => {
    expect(ungroundedNumbers("A média foi 72,6 € e houve 23 pagamentos.", sources)).toEqual(["72,6", "23"]);
  });

  it("ignores 0, 1, years and pseudonyms", () => {
    expect(ungroundedNumbers("Em 2025 o Atleta #14 pagou 1 vez e 0 em atraso.", sources)).toEqual([]);
  });

  it("reports each made-up number once, without sign", () => {
    expect(ungroundedNumbers("Saldo -88 e depois 88.", [])).toEqual(["88"]);
  });
});
