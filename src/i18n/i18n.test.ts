import { describe, expect, it } from "vitest";
import enUS from "@/i18n/locales/en-US/common.json";
import ptBR from "@/i18n/locales/pt-BR/common.json";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...flattenKeys(value as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys.sort();
}

describe("i18n locale parity", () => {
  it("keeps identical translation keys between pt-BR and en-US", () => {
    const ptKeys = flattenKeys(ptBR as Record<string, unknown>);
    const enKeys = flattenKeys(enUS as Record<string, unknown>);

    expect(enKeys).toEqual(ptKeys);
  });

  it("preserves the ExtraiFrame brand name across all locales", () => {
    expect(ptBR.app.name).toBe("ExtraiFrame");
    expect(enUS.app.name).toBe("ExtraiFrame");
  });
});
