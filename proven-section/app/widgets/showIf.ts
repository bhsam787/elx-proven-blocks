import type { SettingDef } from "./settingDefs";

/** Whether a field with `show_if` applies to these settings (editor only). */
export function fieldApplies(def: SettingDef, values: Record<string, unknown>): boolean {
  return !def.show_if || matches(def.show_if, values);
}

function matches(rule: Record<string, unknown>, values: Record<string, unknown>): boolean {
  return Object.entries(rule).every(([key, want]) => {
    // "$any": [rule, rule…] passes when one of them does.
    if (key === "$any") return Array.isArray(want) && want.some((one) => matches(one as Record<string, unknown>, values));
    if (key === "$text") return Object.values(values).some((value) => typeof value === "string" && value.includes(String(want)));
    const have = values[key];
    if (want === "$set") return String(have ?? "").trim() !== "";
    if (Array.isArray(want)) return want.map(String).includes(String(have ?? ""));
    if (typeof want === "boolean") return Boolean(have) === want;
    return String(have ?? "") === String(want);
  });
}
