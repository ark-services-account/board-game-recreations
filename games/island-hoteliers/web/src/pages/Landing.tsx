import { useState, useEffect } from "react";
import { Users, BookOpen, KeyRound, ChevronRight, Plus, X, Clock3, Bot, Building2, Play, Box } from "lucide-react";
import { navigate } from "../router.js";
import { getSavedName, savePlayerName, net } from "../net.js";
import { HOTEL_IDS_ORDER, money } from "../format.js";
import { DEEDS, type HotelId } from "@island-hoteliers/game-data";
import { DeedCardModal } from "../components/DeedCardModal.js";
import "../resort.css";
import {BoardTour} from "../components/BoardTour.js";
import { hotelArt } from "../hotelInfo.js";
import { IslandBackdrop } from "../components/IslandBackdrop.js";

const rules = [
  ["Set off", "Everyone starts with $12,000 and a seaplane. Roll the movement die and travel clockwise along the coast road. Occupied spaces are skipped. Rolling a six gives you another turn."],
  ["Buy a plot", "On a purchase space, pick a plot that touches it. Buy bank land at its price or put it up for auction, where everyone may bid. A rival's undeveloped plot can be bought back for half its land price."],
  ["Build your hotel", "On a planning space, choose a hotel and roll the planning die. Green lets you build at the normal price, 2 doubles the price and red refuses permission. Pick how many buildings to add or decline for free. H completes every remaining building at no cost. Add the leisure facility once all buildings stand."],
  ["Pass the gates", "Passing the red payday gate earns $2,000 from the bank. In games that began with three or more players, payday ends when two remain. Passing the yellow signal gate lets you buy entrances for developed hotels."],
  ["Place entrances", "Put an entrance on a free space beside your hotel. Hatched edges are blocked. The free entrance and free building spaces give you that upgrade at no cost."],
  ["Charge for stays", "Land on a rival's entrance and roll for the number of nights. Pay the nightly rate for that hotel's current stage before the space's own action. Six nights does not earn a bonus turn."],
  ["Win the game", "Before rolling you may tap a property to sell it at auction; if nobody bids you keep it. Debt forces auctions, and unsold plots go back to the bank. The last player who can pay their way wins."]
];
export function LandingPage(){
 const [page,set]=useState<"create"|"join"|"rules"|"hotels"|"tour"|null>(null);
 const [name,rename]=useState(getSavedName());
 useEffect(() => {
   const sync = () => { if (document.activeElement?.tagName !== "INPUT") rename(getSavedName()); };
   window.addEventListener("ark-user", sync);
   return () => window.removeEventListener("ark-user", sync);
 }, []);
 const [code,change]=useState("");
 const [hotel,inspect]=useState<HotelId|null>(null);
 const [session,refresh]=useState(net.session);
 useEffect(()=>net.onMessage(()=>refresh(net.session)),[]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==="Escape")hotel?inspect(null):set(null)};window.addEventListener("keydown",key);return ()=>window.removeEventListener("keydown",key)},[hotel]);
 return <main className="resort">
 <IslandBackdrop/>
 <nav><button onClick={()=>set("tour")}><Box/> 3D board</button><button onClick={()=>set("hotels")}><Building2/> Hotels</button><button onClick={()=>set("rules")}><BookOpen/> How to play</button></nav>
 <div className="menu">
 <h1 aria-label="Island Hoteliers"><span className="islandLogo" data-title="ISLAND">ISLAND</span><span className="hoteliersLogo">Hoteliers</span></h1>
 <div className="actions">
 {session && <button className="sun" onClick={()=>navigate(net.lastState?"/game":"/lobby")}><Play/>Resume {session.code}<ChevronRight/></button>}
 <button className="sun" onClick={()=>set("create")}><Plus/>Create game<ChevronRight/></button>
 <button className="sea" onClick={()=>set("join")}><KeyRound/>Join with code<ChevronRight/></button>
 </div>
 <div className="facts"><span><Users/> 2–5 players</span><span><Clock3/> 40 min</span><span><Bot/> Bots</span></div>
 </div>
 {page && <div className="veil" onClick={()=>set(null)}><section className={'book '+page} role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}>
 <button className="close" aria-label="Close" onClick={()=>set(null)}><X/></button>
 <h2>{{create:"Create game",join:"Join game",rules:"How to play",hotels:"Hotel directory",tour:"Explore the board"}[page]}</h2>
 {page==="tour"?<BoardTour inspect={inspect}/>:page==="rules"?rules.map(([title,body],i)=><div className="rule" key={title}><b>{i+1}</b><div><strong>{title}</strong><p>{body}</p></div></div>):page==="hotels"?<div className="directory">{HOTEL_IDS_ORDER.map((id)=><button key={id} onClick={()=>inspect(id)}><img alt="" src={hotelArt(id)}/>{DEEDS[id].label}<small>Land {money(DEEDS[id].land)}</small></button>)}</div>:
 <form onSubmit={e=>{e.preventDefault();if(!name.trim())return;if(net.session)net.leaveLobby();savePlayerName(name.trim());navigate(page==="create"?"/lobby?create=1":"/lobby?code="+code)}}>
 <p>{page==="create"?"Invite friends with a code or add bots in the lobby.":"Enter the four-character code from your host."}</p>
 <label>Your name<input required autoFocus value={name} maxLength={24} placeholder="Player name" onChange={e=>rename(e.target.value)}/></label>
 {page==="join"&&<label>Access code<input required minLength={4} maxLength={4} placeholder="ABCD" value={code} onChange={e=>change(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,""))}/></label>}
 <button className="sun" disabled={!name.trim()||page==="join"&&code.length!==4}>{page==="create"?"Create lobby":"Join lobby"}<ChevronRight/></button>
 </form>}
 </section></div>}
 {hotel&&<DeedCardModal hotelId={hotel} onClose={()=>inspect(null)}/>}
 </main>
}