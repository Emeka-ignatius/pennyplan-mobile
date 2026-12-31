// The eight business cost categories added 30 Dec 2026 (owner: fewer costs falling to Other): the tile grid's order, each one's
// icon, colour and name, the pick from typed words (driven by the shared business-phrases.v2 fixture), and spoilage as cost of goods.
import { Bike, Droplet, Hammer, PackageX, SprayCan, Ticket, Wifi, Zap } from "@/components/ui/icons";
import { BUSINESS_CATEGORIES, type BusinessCategory } from "@/lib/business/business-fields";
import { COST_OF_GOODS } from "@/lib/business/business-math";
import { businessCopy } from "@/lib/messages/business-copy";
import { businessWords } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import phrases from "@/test/fixtures/business-phrases.v2.json";
import type { LocalEntry } from "@/lib/offline-sync/db";

import { blankBusinessForm, categoryName, fillFromWords, reportFigures } from "./business-logic";
import { COST_TILE_ORDER, COST_VISUALS } from "./business-visuals";

const NEW: readonly BusinessCategory[] = ["DELIVERY", "ELECTRICITY", "DATA_AIRTIME", "REPAIRS", "SUPPLIES", "WATER", "LEVIES", "SPOILAGE"];

describe("the cost tiles", () => {
  it("are eighteen, in the owner's order (four to a row), Other last", () => {
    expect(COST_TILE_ORDER).toEqual([
      "STOCK", "PACKAGING", "TRANSPORT", "DELIVERY",
      "UTILITIES", "ELECTRICITY", "DATA_AIRTIME", "RENT",
      "STAFF", "REPAIRS", "EQUIPMENT", "SUPPLIES",
      "MARKETING", "WATER", "LEVIES", "FEES",
      "SPOILAGE", "OTHER",
    ]);
  });

  it("hold every category the API accepts, once", () => {
    expect([...COST_TILE_ORDER].sort()).toEqual([...BUSINESS_CATEGORIES].sort());
    expect(new Set(COST_TILE_ORDER).size).toBe(18);
  });

  it("draw the web's icons and colours for the new ones (DESIGN.md, Iconography, Business)", () => {
    const look = (c: BusinessCategory) => ({ icon: COST_VISUALS[c].icon, colour: COST_VISUALS[c].colour });
    expect(look("DELIVERY")).toEqual({ icon: Bike, colour: "cat-transport" });
    expect(look("ELECTRICITY")).toEqual({ icon: Zap, colour: "cat-bills" });
    expect(look("DATA_AIRTIME")).toEqual({ icon: Wifi, colour: "cat-airtime" });
    expect(look("REPAIRS")).toEqual({ icon: Hammer, colour: "cat-charges" });
    expect(look("SUPPLIES")).toEqual({ icon: SprayCan, colour: "cat-ajo" });
    expect(look("WATER")).toEqual({ icon: Droplet, colour: "cat-bills" });
    expect(look("LEVIES")).toEqual({ icon: Ticket, colour: "cat-charges" });
    expect(look("SPOILAGE")).toEqual({ icon: PackageX, colour: "cat-food" });
  });

  it("never use one icon for two cost categories", () => {
    const icons = COST_TILE_ORDER.map((c) => COST_VISUALS[c].icon);
    expect(new Set(icons).size).toBe(icons.length);
  });
});

describe("the names", () => {
  it.each(["EN", "PCM"] as const)("every category has a name in %s, on the tiles and in the lists", (lang) => {
    const tiles = businessScreenCopy(lang).costNames;
    const b = businessWords(lang);
    for (const c of BUSINESS_CATEGORIES) {
      expect(tiles[c]?.trim()).toBeTruthy();
      expect(categoryName(b, c)?.trim()).toBeTruthy();
    }
  });

  it("the tiles use the web's English names", () => {
    const tiles = businessScreenCopy("EN").costNames;
    for (const c of BUSINESS_CATEGORIES) expect(tiles[c]).toBe(categoryName(businessCopy, c));
  });

  it("Pidgin no longer calls gas & fuel 'light, water & gas' (light and water have their own now)", () => {
    expect(businessWords("PCM").categoryUtilities).not.toMatch(/light|water/i);
    expect(businessScreenCopy("PCM").costNames.UTILITIES).not.toMatch(/light|water/i);
  });
});

describe("picking from typed words (business-phrases.v2)", () => {
  type Reading = { text: string; expect: { kind: string | null; category: BusinessCategory | null } };
  const readings = (phrases as { readings: Reading[] }).readings.filter((r) => r.expect.kind === "COST" && r.expect.category && NEW.includes(r.expect.category));

  it("has a reading for each new category", () => {
    expect(new Set(readings.map((r) => r.expect.category))).toEqual(new Set(NEW));
  });

  it.each(readings.map((r) => [r.text, r.expect.category] as const))("%s → %s, with the Cost tab picked", (text, category) => {
    const filled = fillFromWords(blankBusinessForm("SALE"), text);
    expect(filled.form).toMatchObject({ kind: "COST", category });
    expect(filled.found.category).toBe(true);
  });
});

describe("the report", () => {
  const at = (day: number) => new Date(2026, 11, day, 9, 0, 0).toISOString();
  let n = 0;
  const entry = (over: Partial<LocalEntry>): LocalEntry => ({
    id: `c${++n}`,
    type: "EXPENSE",
    amountKobo: 100_000,
    categoryId: null,
    accountId: null,
    occurredAt: at(16),
    note: null,
    counterparty: null,
    source: "MANUAL",
    confidence: null,
    businessKind: "COST",
    businessCategory: "OTHER",
    clientUpdatedAt: at(16),
    deleted: false,
    synced: true,
    ...over,
  });
  const range = { first: "2026-12-14", last: "2026-12-16" };

  it("counts spoilage as cost of goods, with stock and packaging; the other new ones are running costs", () => {
    expect([...COST_OF_GOODS].sort()).toEqual(["PACKAGING", "SPOILAGE", "STOCK"]);
    const r = reportFigures(
      [
        entry({ type: "INCOME", businessKind: "SALE", businessCategory: null, amountKobo: 5_000_000 }),
        entry({ businessCategory: "SPOILAGE", amountKobo: 400_000 }),
        entry({ businessCategory: "STOCK", amountKobo: 1_000_000 }),
        ...NEW.filter((c) => c !== "SPOILAGE").map((c) => entry({ businessCategory: c, amountKobo: 100_000 })),
      ],
      range,
      null,
    );
    expect(r.period.costOfGoodsKobo).toBe(1_400_000);
    expect(r.period.operatingCostsKobo).toBe(700_000);
    expect(r.period.grossProfitKobo).toBe(3_600_000);
    expect(r.period.netProfitKobo).toBe(2_900_000);
  });
});
