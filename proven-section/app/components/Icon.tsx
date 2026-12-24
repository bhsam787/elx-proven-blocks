import type { SVGProps } from "react";

/** Line icons for the admin (same family as the storefront's ps-icon). */
const PATHS: Record<string, JSX.Element> = {
  truck: <><path d="M3 6.5h11v9H3zM14 9.5h3.6l3.4 3.6v2.4h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></>,
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  "check-circle": <><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.8 2.8L16.2 9.6" /></>,
  shield: <><path d="M12 3 4.5 6v5.6c0 4.6 3.2 8.4 7.5 9.4 4.3-1 7.5-4.8 7.5-9.4V6z" /><path d="m8.8 12 2.3 2.3 4.2-4.4" /></>,
  star: <path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" /></>,
  sparkle: <path d="M12 3c.7 4.6 2.6 6.6 7 7.3v.1c-4.4.7-6.3 2.7-7 7.3h-.1c-.7-4.6-2.6-6.6-7-7.3v-.1c4.4-.7 6.4-2.7 7-7.3Z" />,
  fire: <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.5-8.3.4 2 1.4 3 2.4 3.6C11.3 7 12.6 4.6 15 3c-.3 2.9.9 4.9 2.2 6.6 1 1.4 1.8 3 1.8 5.1 0 3.7-3.1 6.3-7 6.3Z" />,
  ruler: <><rect x="2.8" y="8" width="18.4" height="8" rx="1.5" /><path d="M6.5 8v3M10 8v4.2M13.5 8v3M17 8v4.2" /></>,
  award: <><circle cx="12" cy="9" r="5.5" /><path d="m8.6 13.4-1.6 7.1 5-2.6 5 2.6-1.6-7.1" /></>,
  tag: <><path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.2 7.2a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.2-7.2a1 1 0 0 1-.3-.7Z" /><circle cx="8.2" cy="8.2" r="1.4" /></>,
  gift: <><rect x="3.5" y="8.5" width="17" height="4" rx="1" /><path d="M5 12.5V20h14v-7.5M12 8.5V20M12 8.5S10.8 4 8.3 4a2.2 2.2 0 0 0 0 4.5H12M12 8.5S13.2 4 15.7 4a2.2 2.2 0 0 1 0 4.5H12" /></>,
  play: <><circle cx="12" cy="12" r="9" /><path d="m10 8.6 5.2 3.4L10 15.4z" fill="currentColor" /></>,
  box: <><path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2z" /><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21" /></>,
  eye: <><path d="M2.8 12s3.4-6.5 9.2-6.5 9.2 6.5 9.2 6.5-3.4 6.5-9.2 6.5S2.8 12 2.8 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  cart: <><path d="M3 4h2.2l2.2 11h10.2l2-7.6H6.3" /><circle cx="9" cy="19" r="1.4" /><circle cx="17" cy="19" r="1.4" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />,
  trophy: <><path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z" /><path d="M7.5 6H4.5v1.5A3 3 0 0 0 7.6 10.5M16.5 6h3v1.5a3 3 0 0 1-3.1 3M12 13.5V17M8.5 20h7l-.8-3H9.3z" /></>,
  trend: <><path d="M3.5 16.5 9 11l3.5 3.5 8-8" /><path d="M15 6.5h5.5V12" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2.2" /><path d="M16 8V6.2A2.2 2.2 0 0 0 13.8 4H6.2A2.2 2.2 0 0 0 4 6.2v7.6A2.2 2.2 0 0 0 6.2 16H8" /></>,
  external: <><path d="M13.5 4.5h6v6M19.5 4.5l-8.5 8.5" /><path d="M18 14v4.2a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 18.2V7.8A1.8 1.8 0 0 1 5.8 6H10" /></>,
  desktop: <><rect x="3" y="4.5" width="18" height="12" rx="2" /><path d="M9 20h6M12 16.5V20" /></>,
  phone: <><rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4" /><path d="M10.5 18h3" /></>,
  tablet: <><rect x="4.5" y="2.8" width="15" height="18.4" rx="2.2" /><path d="M10.5 18.2h3" /></>,
  arrow: <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  users: <><circle cx="9" cy="8.5" r="3.3" /><path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5" /><circle cx="16.8" cy="9.3" r="2.6" /><path d="M15.8 14.6c2.3-.2 4.2 1.2 4.7 4.2" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  flask: <><path d="M9.5 3.5h5M10.5 3.5v5.2L5 18.2a1.6 1.6 0 0 0 1.4 2.3h11.2a1.6 1.6 0 0 0 1.4-2.3l-5.5-9.5V3.5" /><path d="M7.4 14h9.2" /></>,
  layers: <><path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8z" /><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5" /></>,
  globe: <><circle cx="12" cy="12" r="8.7" /><path d="M3.3 12h17.4M12 3.3c2.4 2.5 3.5 5.4 3.5 8.7s-1.1 6.2-3.5 8.7c-2.4-2.5-3.5-5.4-3.5-8.7s1.1-6.2 3.5-8.7Z" /></>,
  wand: <><path d="m4 20 11-11M14 4.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6zM19 9.5l.4 1.2 1.2.4-1.2.4-.4 1.2-.4-1.2-1.2-.4 1.2-.4z" /></>,
  return: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>,
  leaf: <><path d="M5 19c0-8 5-13.5 15-14-.2 9.8-5.6 15-14 15" /><path d="M5 19c3-4 6-6.5 9.5-8.5" /></>,
  "badge-check": <><path d="M12 2.8l2.3 1.7 2.8-.2.9 2.7 2.4 1.5-.9 2.7.9 2.7-2.4 1.5-.9 2.7-2.8-.2L12 19.6l-2.3-1.7-2.8.2L6 15.4l-2.4-1.5.9-2.7-.9-2.7L6 7l.9-2.7 2.8.2z" /><path d="m8.8 11.4 2.2 2.2 4.2-4.3" /></>,
  chat: <path d="M20 12.2c0 4-3.6 7.3-8 7.3-1.2 0-2.3-.2-3.3-.6L4 20l1.2-3.8A7 7 0 0 1 4 12.2C4 8.2 7.6 5 12 5s8 3.2 8 7.2Z" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  "arrow-right": <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  bolt: <path d="M13 2.8 4.8 13.5H11l-1 7.7 8.2-10.7H12z" />,
  type: <><path d="M5 7V5h14v2M12 5v14M9 19h6" /></>,
  cursor: <path d="m5 3.5 13.5 6.2-5.6 1.7 3.6 6.3-2.4 1.4-3.6-6.3-4 4.1z" />,
  image: <><rect x="3.5" y="5" width="17" height="14" rx="2.2" /><circle cx="9" cy="10" r="1.6" /><path d="m4 17.5 5-4.5 3.5 3 3-2.5 4.5 4" /></>,
  square: <rect x="4.5" y="4.5" width="15" height="15" rx="3" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.4" /><rect x="13" y="4" width="7" height="7" rx="1.4" /><rect x="4" y="13" width="7" height="7" rx="1.4" /><rect x="13" y="13" width="7" height="7" rx="1.4" /></>,
  alignLeft: <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />,
  alignCenter: <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />,
  alignRight: <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />,
};

/** Whether the admin can draw this icon (icon pickers). */
export const hasIcon = (name: string) => name in PATHS;

export function Icon({
  name,
  size = 18,
  ...props
}: { name: string; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {PATHS[name] ?? PATHS.check}
    </svg>
  );
}
