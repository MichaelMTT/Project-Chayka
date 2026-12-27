import { useId } from "react";

const BODY =
  "M112 20Q150 38 188 20L224 32Q246 40 254 62L291 208Q274 224 246 227L220 132Q216 200 225 276Q150 296 75 276Q84 200 80 132L54 227Q26 224 9 208L46 62Q54 40 76 32Z";
const SLEEVE = "M76 32Q54 40 46 62L9 208Q26 224 54 227L80 132Q82 78 92 27Z";
const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
};
const surname = (name: string) => name.split(" ").slice(1).join(" ") || name;

/** The back of a sweater in the club's colours, with the player's name and number */
export function Jersey({
  name,
  number,
  field,
  trim,
}: {
  name: string;
  number: number;
  field: string;
  trim: string;
}) {
  const id = useId(),
    text = surname(name).toUpperCase();
  // Letters in the accent only when they can be read on the sweater.
  const ink = Math.abs(light(field) - light(trim)) > 0.35 ? trim : "#ffffff",
    edge = light(ink) > 0.5 ? "#00000066" : "#ffffff99";
  const arm = (
    <g clipPath={`url(#${id}s)`}>
      <rect width="150" height="300" fill={field} />
      <g transform="translate(31 220) rotate(14)">
        <rect x="-60" width="130" y="-22" height="60" fill={trim} />
        <rect x="-60" width="130" y="-34" height="7" fill="#fff" />
        <rect x="-60" width="130" y="-46" height="7" fill={trim} />
      </g>
      <path d={SLEEVE} fill="#000" fillOpacity=".14" />
    </g>
  );
  return (
    <svg className="pc-jersey" aria-hidden="true" viewBox="0 0 300 300">
      <defs>
        <clipPath id={id + "b"}>
          <path d={BODY} />
        </clipPath>
        <clipPath id={id + "s"}>
          <path d={SLEEVE} />
        </clipPath>
        <linearGradient id={id + "f"}>
          <stop offset=".25" stopColor="#000" stopOpacity=".36" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".1" />
          <stop offset=".76" stopColor="#000" stopOpacity=".38" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}b)`}>
        <rect width="300" height="300" fill={field} />
        <path d="M50 262Q150 284 250 262V300H50Z" fill={trim} />
        <path d="M50 247Q150 269 250 247V254Q150 276 50 254Z" fill="#fff" />
        <path d="M50 233Q150 255 250 233V240Q150 262 50 240Z" fill={trim} />
      </g>
      {arm}
      <g transform="matrix(-1 0 0 1 300 0)">{arm}</g>
      <path d={BODY} fill={`url(#${id}f)`} />
      <path d="M109 17Q150 46 191 17L186 12Q150 34 114 12Z" fill={trim} stroke="#0005" />
      <g
        fill={ink}
        stroke={edge}
        strokeLinejoin="round"
        paintOrder="stroke"
        textAnchor="middle"
        fontFamily="var(--bl-display)"
        fontWeight="800"
      >
        <text
          x="150"
          y="84"
          fontSize="28"
          letterSpacing="1.5"
          strokeWidth="2"
          {...(text.length > 9 && { textLength: 124, lengthAdjust: "spacingAndGlyphs" })}
        >
          {text}
        </text>
        <text x="150" y="203" fontSize="146" strokeWidth="6">
          {number}
        </text>
      </g>
      <path d={BODY} fill="none" stroke="#fff" strokeOpacity=".16" />
    </svg>
  );
}
