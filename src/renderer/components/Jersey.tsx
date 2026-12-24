import { useId } from "react";
import { surname } from "../models/cardModel.mjs";
import { kitFor } from "../models/jerseyKits.mts";
import type { Player } from "../types";

const BODY = "M112 20Q150 38 188 20L224 32Q246 40 254 62L291 208Q274 224 246 227L220 132Q216 200 225 276Q150 296 75 276Q84 200 80 132L54 227Q26 224 9 208L46 62Q54 40 76 32Z";
const SLEEVE = "M76 32Q54 40 46 62L9 208Q26 224 54 227L80 132Q82 78 92 27Z";

/** The back of a club's home sweater with the player's name and number. */
export function Jersey({ p, club }: { p: Player; club: string }) {
  const id = useId(), kit = kitFor(club), name = surname(p.name), number = p.bio.number;
  const cuff = kit.cuff ?? kit.hem;
  let y = 292;
  const hem = kit.hem.map(([color, height], i) => {
    y -= i ? height : height + 6;
    return <path key={i} fill={color} d={`M50 ${y}Q150 ${y + 22} 250 ${y}V${y + height + 8}Q150 ${y + height + 30} 50 ${y + height + 8}Z`} />;
  }).reverse();
  let up = 0;
  const bands = cuff.map(([color, height], i) => {
    up += height;
    return <rect key={i} x="-60" width="130" y={-up} height={height + (i ? .6 : 40)} fill={color} />;
  });
  const arm = <g clipPath={`url(#${id}s)`}>
    <rect width="150" height="300" fill={kit.sleeve ?? kit.body} />
    <g transform="translate(31 220) rotate(14)">{bands}</g>
    <path d={SLEEVE} fill={`url(#${id}a)`} />
    <path d="M80 60Q60 90 52 140M70 130Q58 165 50 205M34 118Q30 150 22 180" fill="none" stroke="#000" strokeOpacity=".2" strokeWidth="5" strokeLinecap="round" />
  </g>;
  let chest = 150 + (kit.chest?.reduce((n, [, h]) => n + h, 0) ?? 0) / 2;
  return <svg className="pc-jersey" aria-hidden="true" viewBox="0 0 300 300">
    <defs>
      <clipPath id={id + "b"}><path d={BODY} /></clipPath>
      <clipPath id={id + "s"}><path d={SLEEVE} /></clipPath>
      <linearGradient id={id + "a"} x1="0" x2="1" y1=".4" y2=".6"><stop stopColor="#000" stopOpacity=".34" /><stop offset=".4" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#000" stopOpacity=".32" /></linearGradient>
      <linearGradient id={id + "f"}><stop offset=".25" stopColor="#000" stopOpacity=".36" /><stop offset=".38" stopColor="#fff" stopOpacity=".05" /><stop offset=".5" stopColor="#fff" stopOpacity=".11" /><stop offset=".64" stopColor="#000" stopOpacity=".02" /><stop offset=".76" stopColor="#000" stopOpacity=".38" /></linearGradient>
      <pattern id={id + "m"} width="3" height="3" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".55" fill="#000" fillOpacity=".22" /></pattern>
    </defs>
    <g clipPath={`url(#${id}b)`}>
      <rect width="300" height="300" fill={kit.body} />
      {kit.chest?.map(([color, height], i) => { chest -= height; return <path key={i} fill={color} d={`M60 ${chest}Q150 ${chest + 12} 240 ${chest}V${chest + height + .6}Q150 ${chest + height + 12.6} 60 ${chest + height + .6}Z`} />; })}
      {kit.peaks && <path fill={kit.peaks} d="M60 252L84 226L101 243L128 216L150 238L172 216L199 243L216 226L240 252V300H60Z" />}
      {hem}
      <path d="M80 132Q84 200 75 280H60V60H92ZM220 132Q216 200 225 280H240V60H208Z" fill="#000" fillOpacity=".12" />
    </g>
    {arm}
    <g transform="matrix(-1 0 0 1 300 0)">{arm}</g>
    <g clipPath={`url(#${id}b)`}>
      {kit.yoke && kit.yoke !== kit.body && <path fill={kit.yoke} d="M36 78Q58 40 76 22H224Q242 40 264 78Q214 62 196 58Q150 68 104 58Q86 62 36 78Z" />}
      <path d={BODY} fill={`url(#${id}f)`} />
      <path d={BODY} fill={`url(#${id}m)`} />
      <path d="M96 236Q118 226 122 204M204 236Q182 226 178 204M110 258Q150 268 190 258" fill="none" stroke="#000" strokeOpacity=".16" strokeWidth="6" strokeLinecap="round" />
    </g>
    <path d="M109 17Q150 46 191 17L186 12Q150 34 114 12Z" fill={kit.collar} stroke="#0005" />
    <path d="M114 12Q150 34 186 12Q150 22 114 12Z" fill="#000" fillOpacity=".55" />
    <g fill={kit.ink} stroke={kit.outline} strokeLinejoin="round" paintOrder="stroke" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif" fontWeight="800">
      <text x="150" y="84" fontSize="28" letterSpacing="1.5" strokeWidth="2" {...(name.length > 9 ? { textLength: 124, lengthAdjust: "spacingAndGlyphs" as const } : {})}>{name}</text>
      {number != null && <>
        <text x="150" y="203" fontSize="146" strokeWidth="8">{number}</text>
        <text x="61" y="110" fontSize="27" strokeWidth="2.5" transform="rotate(14 61 104)">{number}</text>
        <text x="239" y="110" fontSize="27" strokeWidth="2.5" transform="rotate(-14 239 104)">{number}</text>
      </>}
    </g>
    <path d={BODY} fill="none" stroke="#fff" strokeOpacity=".16" />
  </svg>;
}
