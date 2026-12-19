/** Modal rendering BOTH faces of a hotel deed (cost face + tariff face) from DEEDS data, styled per theme. */

import {useEffect,useRef,useState} from "react";
import {COST_ROW_STARS,FACILITY_ROW_STARS} from "../stars.js";
import { DEEDS } from "@hotel-tycoon/game-data";
import type { HotelId } from "@hotel-tycoon/game-data";
import { HOTEL_THEMES, money } from "../format.js";

function stars(n: number): string {
  return "★".repeat(Math.max(0, n));
}

export function DeedCardModal({ hotelId, onClose }: { hotelId: HotelId; onClose: () => void }) {
  const [back,flip]=useState(false);
  const front=useRef<HTMLCanvasElement>(null),rear=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose()};
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[onClose]);
  useEffect(()=>{void import("../three/modelkit/prints.js").then(({paintDeed})=>{
    if(front.current&&rear.current) return Promise.all([paintDeed(front.current,hotelId,"cost"),paintDeed(rear.current,hotelId,"tariff")])
  })},[hotelId]);
  const deed = DEEDS[hotelId];
  const theme = HOTEL_THEMES[hotelId];


  return (
    <div className="deed-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="deed-view" onClick={e=>e.stopPropagation()}>
        <div className="original"><button aria-label="Flip deed" className={"paper"+(back?" flipped":"")} onClick={()=>flip(!back)}><canvas ref={front}/><canvas ref={rear}/></button><button className="btn btn-outline small" onClick={()=>flip(!back)}>Flip deed</button></div>
        <div className="deed-stack">
        {/* ---------------- cost face ---------------- */}
        <article
          className="deed-face deed-cost"
          style={{ background: `linear-gradient(160deg, ${theme.bgFrom}, ${theme.bgTo})`, color: theme.ink }}
        >
          <header className="deed-plate" style={{ background: theme.accent }}>
            <h3>{deed.label}</h3>
          </header>
          <div className="deed-frontage">
            <span className="airplane-glyph" aria-hidden>✈</span>
            <span>Land {money(deed.land)} / Repurchase {money(deed.repurchase)} / Entrance {money(deed.entrance)}</span>
          </div>
          <ul className="build-rows">
            {deed.buildingCostsInOrder.map((cost, i) => {
              const stage = i + 1; // buildings present after this stage is built
              return (
                <li key={i}>
                  <span className="b-icon" aria-hidden>{"▮".repeat(stage)}</span>
                  <span className="b-line" />
                  <strong>{money(cost)}</strong>
                  <span className="b-stars">{stars(COST_ROW_STARS[hotelId][i])}</span>
                </li>
              );
            })}
            <li className="facility-row">
              <span className="b-icon" aria-hidden>◆</span>
              <span className="b-line" />
              <strong>{money(deed.facilityCost)}</strong>
              <span className="b-stars">{stars(FACILITY_ROW_STARS[hotelId])}</span>
            </li>
          </ul>
        </article>

        {/* ---------------- tariff face ---------------- */}
        <article
          className="deed-face deed-tariff"
          style={{ background: `linear-gradient(200deg, ${theme.bgFrom}, ${theme.bgTo})`, color: theme.ink }}
        >
          <header className="deed-plate" style={{ background: theme.accent }}>
            <h3>{deed.label} — stay tariffs</h3>
          </header>
          <table className="tariff-grid">
            <thead>
              <tr>
                <th />
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <th key={n}>{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {deed.tariffRows.map((row, i) => (
                <tr key={i}>
                  <td className="stage-cell">
                    <span className="s-build" aria-hidden>{"▮".repeat(row.buildingsPresent)}</span>
                    {"★".repeat(row.tariffStars)}
                    {row.facilityPresent && <span title="facility">◆</span>}
                  </td>
                  {row.stayTotals.map((amount, j) => (
                    <td key={j}>{money(amount)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </article>

        <button className="btn btn-outline deed-close" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}
