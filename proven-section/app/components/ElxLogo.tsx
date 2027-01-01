/**
 * The ELX: Sections, Cart & Bundles logo. Same family as ELX Chatbot (orange tile, ELX
 * wordmark). The mark is a store page in a rounded tile: the middle section is
 * highlighted and checked, a proven section on your page.
 */
function MarkShapes({ inverted = false }: { inverted?: boolean }) {
  const tile = inverted ? "#ffffff" : "#FC4C02";
  const ink = inverted ? "#FC4C02" : "#ffffff";
  return (
    <>
      <rect x="1.5" y="0" width="24" height="24" rx="6.5" fill={tile} />
      <rect x="5.3" y="4.2" width="16.4" height="2.8" rx="1.4" fill={ink} opacity="0.55" />
      <rect x="5.3" y="8.7" width="16.4" height="7.4" rx="2.6" fill={ink} />
      <rect x="8.65" y="12.25" width="5" height="2.1" rx="1.05" transform="rotate(43.603 11.15 13.3)" fill={tile} />
      <rect x="10.343" y="11.2" width="8.114" height="2.1" rx="1.05" transform="rotate(-42.979 14.4 12.25)" fill={tile} />
      <rect x="5.3" y="17.8" width="9.6" height="2.8" rx="1.4" fill={ink} opacity="0.55" />
    </>
  );
}
const ELX = ["M37.4596 13.3661H51.2292V10.6876H37.4596V7.24931H51.5786V4.41553H34.4872V19.5826H51.756V16.7488H37.4596V13.3661Z", "M57.019 4.41544H53.9745V19.5825H69.685V16.7488H57.019V4.41544Z", "M83.5977 11.7189L91.5223 4.41544H87.463L81.7122 9.98872L75.8672 4.41544H71.4973L79.4995 12.0073L71.281 19.5825H75.3626L81.3462 13.7153L87.6182 19.5825H92.088L83.5977 11.7189Z"];

export function ElxMark({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 27 24" width={size} height={(size * 24) / 27} aria-hidden="true">
      <MarkShapes inverted={inverted} />
    </svg>
  );
}

/** Mark + ELX wordmark + product name. */
export function ElxLogo({ height = 26, inverted = false }: { height?: number; inverted?: boolean }) {
  const ink = inverted ? "#ffffff" : "#303030";
  return (
    <span className="pv-logo" style={{ height }}>
      <svg viewBox="0 0 94 24" height={height} width={(height * 94) / 24} role="img" aria-label="ELX">
        <MarkShapes inverted={inverted} />
        {ELX.map((d) => (
          <path key={d.slice(0, 12)} d={d} fill={ink} />
        ))}
      </svg>
      <span className="pv-logo__name" style={{ fontSize: `min(${height * 0.78}px, 3.8vw)` }}>
        Sections, Cart &amp; Bundles
      </span>
    </span>
  );
}
