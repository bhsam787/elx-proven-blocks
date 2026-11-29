import type { Settings } from "./registry";

/** One-click looks: they only touch the shared Style settings a section has. */
export const STYLE_PRESETS: { id: string; label: string; swatch: [string, string]; values: Settings }[] = [
  {
    id: "clean",
    label: "Clean",
    swatch: ["#ffffff", "#2f6b4f"],
    values: { accent_color: "#2f6b4f", background_color: "", text_color: "", show_border: true, corner_radius: 12 },
  },
  {
    id: "bold",
    label: "Bold",
    swatch: ["#111827", "#f59e0b"],
    values: { accent_color: "#111827", background_color: "#fff7ed", text_color: "#111827", show_border: false, corner_radius: 16 },
  },
  {
    id: "soft",
    label: "Soft",
    swatch: ["#fdf2f8", "#be185d"],
    values: { accent_color: "#be185d", background_color: "#fdf2f8", text_color: "", show_border: false, corner_radius: 20 },
  },
  {
    id: "dark",
    label: "Dark",
    swatch: ["#0f172a", "#fbbf24"],
    values: { accent_color: "#fbbf24", background_color: "#0f172a", text_color: "#f8fafc", show_border: false, corner_radius: 14 },
  },
  {
    id: "sharp",
    label: "Sharp",
    swatch: ["#ffffff", "#000000"],
    values: { accent_color: "#000000", background_color: "", text_color: "", show_border: true, corner_radius: 0 },
  },
];

/** The preset applied to the settings this section actually has. */
export function applyPreset(settings: Settings, preset: Settings): Settings {
  const next = { ...settings };
  for (const [key, value] of Object.entries(preset)) if (key in settings) next[key] = value;
  return next;
}

/** Which preset the settings match right now (if any). */
export function activePreset(settings: Settings): string | null {
  return (
    STYLE_PRESETS.find((preset) =>
      Object.entries(preset.values).every(([key, value]) => !(key in settings) || settings[key] === value),
    )?.id ?? null
  );
}
