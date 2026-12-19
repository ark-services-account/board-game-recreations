import { useState, useEffect } from "react";
import { Users, BookOpen, KeyRound, ChevronRight, Plus, X, Clock3, Bot, Building2, Play, Box } from "lucide-react";
import { navigate } from "../router.js";
import { getSavedName, savePlayerName, net } from "../net.js";
import { HOTEL_IDS_ORDER, money } from "../format.js";
import { DEEDS, type HotelId } from "@hotel-tycoon/game-data";
import { DeedCardModal } from "../components/DeedCardModal.js";
import "../resort.css";
import {BoardTour} from "../components/BoardTour.js";

const rules = [
  ["Take off", "Each player starts with $12,000 and a plane. Roll and follow the arrows. Move past occupied spaces to the next open one. A six on the movement die earns another turn."],
  ["Buy a plot", "On a purchase space, choose an adjoining plot. Buy open land or start a bank auction. Everyone can bid. An undeveloped rival plot can be repurchased at the printed price."],
  ["Build your hotel", "On a permit space, pick a hotel and roll first. Green offers the normal price, 2 doubles it and red refuses permission. Choose how many to build or decline at no cost. H finishes every remaining building for free. Add the leisure facility once all buildings are up."],
  ["Pass the airport", "Cross red at the hangar to collect $2,000. In games starting with three or more players, this stops when two remain. Cross yellow at the tower to buy entrances for developed sites."],
  ["Place entrances", "Choose an open space beside your hotel. Striped edges are off limits. A free entrance or free building space gives you the corresponding upgrade at no cost."],
  ["Collect the bill", "At a rival entrance, roll for the number of nights. Pay the rate for the current building stage before taking the space action. Six nights gives no bonus turn."],
  ["Win the game", "Tap your property before rolling to sell it at auction. Keep it if nobody bids. Debt forces an auction, and unsold sites then return to the bank. The last solvent tycoon wins."]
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
 <nav><button onClick={()=>set("tour")}><Box/> 3D board</button><button onClick={()=>set("hotels")}><Building2/> Hotels</button><button onClick={()=>set("rules")}><BookOpen/> How to play</button></nav>
 <div className="menu">
 <h1 aria-label="Hotel Tycoon"><span className="hotelLogo" data-title="HOTEL">HOTEL</span><span className="tycoonLogo">Tycoon</span></h1>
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
 {page==="tour"?<BoardTour inspect={inspect}/>:page==="rules"?rules.map(([title,body],i)=><div className="rule" key={title}><b>{i+1}</b><div><strong>{title}</strong><p>{body}</p></div></div>):page==="hotels"?<div className="directory">{HOTEL_IDS_ORDER.map((id,i)=><button key={id} onClick={()=>inspect(id)}><img src={import.meta.env.BASE_URL+'edition/cards/H0'+(i+1)+'.jpg'}/>{DEEDS[id].label}<small>Land {money(DEEDS[id].land)}</small></button>)}</div>:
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