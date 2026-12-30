import { useEffect, useRef } from "react";
import { drawIce, DETAIL } from "../match/drawRink";
import { height, origin, width, type Situation } from "./formation.mts";

export function UnitIce({ unit }: { unit: Situation }) {
  const ice = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ice.current?.getContext("2d");
    if (!g) return;
    g.save();
    g.clearRect(0, 0, width * DETAIL, height * DETAIL);
    g.setTransform(0, -DETAIL, DETAIL, 0, (width * DETAIL) / 2, origin(unit) * DETAIL);
    drawIce(g, null);
    g.restore();
  }, [unit]);
  return <canvas aria-hidden="true" ref={ice} width={width * DETAIL} height={height * DETAIL} />;
}
