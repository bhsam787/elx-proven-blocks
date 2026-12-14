import { useEffect, useState } from "react";
import { timeAgo } from "../utils/time";

/** "3 min ago", filled in after hydration (server and browser clocks differ). */
export function Ago({ iso, prefix = "" }: { iso: string; prefix?: string }) {
  const [text, setText] = useState("");
  useEffect(() => setText(`${prefix}${timeAgo(iso)}`), [iso, prefix]);
  return <>{text}</>;
}
