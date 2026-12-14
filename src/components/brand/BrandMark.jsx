import { useId } from "react";

/**
 * Vantyx Systems mark: charcoal shield, metallic silver hairline, signature orange "V".
 */
export default function BrandMark({ size = 38, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const silver = `vantyx-silver-${uid}`;
  const orange = `vantyx-orange-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Vantyx Systems"
      className={className}
    >
      <defs>
        <linearGradient id={silver} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#f6f8fa" />
          <stop offset="0.45" stopColor="#a9b2bc" />
          <stop offset="1" stopColor="#e4e9ee" />
        </linearGradient>
        <linearGradient id={orange} x1="13" y1="14" x2="35" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ff9445" />
          <stop offset="1" stopColor="#ef5a06" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="45"
        height="45"
        rx="12"
        fill="#0d0f12"
        stroke={`url(#${silver})`}
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <path
        d="M13 15.5 24 33.5l11-18"
        fill="none"
        stroke={`url(#${orange})`}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18.5 15.5 24 24.7l5.5-9.2"
        fill="none"
        stroke={`url(#${silver})`}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.9"
      />
      <circle cx="24" cy="39.5" r="1.5" fill={`url(#${orange})`} />
    </svg>
  );
}