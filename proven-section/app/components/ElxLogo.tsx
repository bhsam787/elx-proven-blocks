/**
 * The ELX - Proven Section logo. Same family as ELX Chatbot: the rounded
 * speech-bubble mark and the ELX wordmark, with stacked section bars and a
 * check (a proven section) inside the bubble.
 */
const BUBBLE = "M16.1485 0.799988C18.8904 0.799988 21.5202 1.88944 23.459 3.82831C25.3978 5.76716 26.4873 8.39693 26.4873 11.1389C26.4892 12.5119 26.2163 13.8696 25.6856 15.1359C25.2192 16.2486 24.5619 17.27 23.7442 18.1535L24.7403 22.1301L24.7383 22.131C24.774 22.275 24.7721 22.4256 24.7325 22.5685C24.6927 22.7117 24.6167 22.8424 24.5117 22.9474C24.4067 23.0525 24.2759 23.1284 24.1328 23.1682C23.9897 23.2079 23.8385 23.2099 23.6944 23.174L16.8174 21.4553C16.5965 21.4694 16.3731 21.4767 16.1485 21.4767H10.9795C8.23768 21.4767 5.60781 20.3881 3.66898 18.4494C1.73017 16.5106 0.640724 13.8807 0.640656 11.1389C0.640656 8.39689 1.73011 5.76717 3.66898 3.82831C5.60784 1.88944 8.23756 0.799988 10.9795 0.799988H16.1485Z";
const ELX = ["M37.4596 13.3661H51.2292V10.6876H37.4596V7.24931H51.5786V4.41553H34.4872V19.5826H51.756V16.7488H37.4596V13.3661Z", "M57.019 4.41544H53.9745V19.5825H69.685V16.7488H57.019V4.41544Z", "M83.5977 11.7189L91.5223 4.41544H87.463L81.7122 9.98872L75.8672 4.41544H71.4973L79.4995 12.0073L71.281 19.5825H75.3626L81.3462 13.7153L87.6182 19.5825H92.088L83.5977 11.7189Z"];

export function ElxMark({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  const fill = inverted ? "#ffffff" : "#FC4C02";
  const ink = inverted ? "#FC4C02" : "#ffffff";
  return (
    <svg viewBox="0 0 27 24" width={size} height={(size * 24) / 27} aria-hidden="true">
      <path d={BUBBLE} fill={fill} />
      <rect x="6.4" y="6.2" width="14.2" height="3.3" rx="1.65" fill={ink} />
      <rect x="6.4" y="12.1" width="7.4" height="3.3" rx="1.65" fill={ink} opacity="0.85" />
      <path d="M15.6 13.7l1.7 1.7 3.4-3.6" fill="none" stroke={ink} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Mark + ELX wordmark + product name. */
export function ElxLogo({ height = 26, inverted = false }: { height?: number; inverted?: boolean }) {
  const ink = inverted ? "#ffffff" : "#0F172A";
  return (
    <span className="pv-logo" style={{ height }}>
      <svg viewBox="0 0 94 24" height={height} width={(height * 94) / 24} role="img" aria-label="ELX">
        <path d={BUBBLE} fill={inverted ? "#ffffff" : "#FC4C02"} />
        <rect x="6.4" y="6.2" width="14.2" height="3.3" rx="1.65" fill={inverted ? "#FC4C02" : "#ffffff"} />
        <rect x="6.4" y="12.1" width="7.4" height="3.3" rx="1.65" fill={inverted ? "#FC4C02" : "#ffffff"} opacity="0.85" />
        <path d="M15.6 13.7l1.7 1.7 3.4-3.6" fill="none" stroke={inverted ? "#FC4C02" : "#ffffff"} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        {ELX.map((d) => (
          <path key={d.slice(0, 12)} d={d} fill={ink} />
        ))}
      </svg>
      <span className="pv-logo__name" style={{ fontSize: height * 0.78 }}>
        Proven Section
      </span>
    </span>
  );
}
