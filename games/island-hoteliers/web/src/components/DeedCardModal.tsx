/** Modal showing both faces of a hotel deed (costs and stay prices) from DEEDS data. */

import {useEffect,useRef,useState} from "react";
import { DEEDS, tariffRowFor } from "@island-hoteliers/game-data";
import { HOTEL_INFO } from "../hotelInfo.js";
import type { HotelId } from "@island-hoteliers/game-data";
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
        <div className="deed-card"><button aria-label="Flip deed" className={"paper"+(back?" flipped":"")} onClick={()=>flip(!back)}><canvas ref={front}/><canvas ref={rear}/></button><button className="btn btn-outline small" onClick={()=>flip(!back)}>Flip deed</button></div>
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
                  <span className="b-stars">{stars(tariffRowFor(deed, i + 1, false).tariffStars)}</span>
                </li>
              );
            })}
            <li className="facility-row">
              <span className="b-icon" aria-hidden>◆ {HOTEL_INFO[hotelId].facility}</span>
              <span className="b-line" />
              <strong>{money(deed.facilityCost)}</strong>
              <span className="b-stars">{stars(tariffRowFor(deed, deed.buildingCostsInOrder.length, true).tariffStars)}</span>
            </li>
          </ul>
        </article>

        {/* ---------------- tariff face ---------------- */}
        <article
          className="deed-face deed-tariff"
          style={{ background: `linear-gradient(200deg, ${theme.bgFrom}, ${theme.bgTo})`, color: theme.ink }}
        >
          <header className="deed-plate" style={{ background: theme.accent }}>
            <h3>{deed.label}: price of a stay</h3>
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
