import { useEffect, useState } from "react";

export type CardView = "desktop" | "mobile";
const KEY = "elx:library-view";

/** Desktop | Mobile previews on the library and popular cards: one choice, remembered per browser. */
export function useCardView() {
  const [view, setView] = useState<CardView>("desktop");
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "mobile") setView("mobile");
    } catch {
      /* storage blocked: keep desktop */
    }
  }, []);
  const choose = (next: CardView) => {
    setView(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage blocked */
    }
  };
  return [view, choose] as const;
}
