import { CATEGORY_TOKEN, CATEGORY_VISUALS, categoryKeyFromId, categoryToken, visualFor } from "./category-tile";

/** The built-in category keys the API seeds (the same list as the web's components/category-icons.test.ts). */
const API_KEYS = [
  "airtime_data", "transport", "transport_bus", "transport_keke", "transport_okada", "transport_ride_hailing", "food",
  "money_given", "money_given_family", "money_given_gifts", "pos_bank_charges", "ajo_contributions", "rent", "school_fees",
  "religious_giving", "business_stock", "utilities", "health", "shopping", "other_expense", "salary_wages", "business_sales", "gifts_received", "other_income",
];

describe("category tiles", () => {
  it("covers every built-in category", () => {
    for (const key of API_KEYS) expect(CATEGORY_VISUALS[key]).toBeDefined();
  });

  it("never uses the same icon for two meanings", () => {
    const seen = new Map<unknown, string>();
    for (const [key, v] of Object.entries(CATEGORY_VISUALS)) {
      expect(seen.get(v.icon)).toBeUndefined();
      seen.set(v.icon, key);
    }
  });

  it("draws each in a pp-cat-* token (income in the income green)", () => {
    expect(categoryToken("cat_food", "EXPENSE")).toBe("cat-food");
    expect(categoryToken("cat_salary_wages", "INCOME")).toBe("income");
    for (const t of Object.values(CATEGORY_TOKEN)) expect(t === "income" || t.startsWith("cat-")).toBe(true);
  });

  it("reads the key from a built-in id and gives custom categories a calm fallback", () => {
    expect(categoryKeyFromId("cat_transport_keke")).toBe("transport_keke");
    expect(categoryKeyFromId("ckx123")).toBeNull();
    expect(visualFor("ckx123", "EXPENSE")).toBe(CATEGORY_VISUALS.other_expense);
    expect(visualFor(null, "INCOME")).toBe(CATEGORY_VISUALS.other_income);
  });
});
