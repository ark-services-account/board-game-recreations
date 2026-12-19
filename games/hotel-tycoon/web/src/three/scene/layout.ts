import * as THREE from "three";
import type { HotelId } from "@hotel-tycoon/game-data";

// One projective transform registers both the texture and the physical pieces.
// Corners and icon centres measured on B01, unmodified 1600 x 898 retail photo.
const [a,b,c,d] = [[372,23],[1181,23],[1300,877],[207,866]];
const dx1=b[0]-c[0], dx2=d[0]-c[0], dx3=a[0]-b[0]+c[0]-d[0];
const dy1=b[1]-c[1], dy2=d[1]-c[1], dy3=a[1]-b[1]+c[1]-d[1];
const det=dx1*dy2-dx2*dy1;
const g=(dx3*dy2-dx2*dy3)/det, h=(dx1*dy3-dx3*dy1)/det;
export const TO_PHOTO = new THREE.Matrix3().set(
  b[0]*(1+g)-a[0],d[0]*(1+h)-a[0],a[0],
  b[1]*(1+g)-a[1],d[1]*(1+h)-a[1],a[1],
  g,h,1
);
const FROM_PHOTO=TO_PHOTO.clone().invert();
export function point(u:number,v:number): [number,number] {
  const p=new THREE.Vector3(u,v,1).applyMatrix3(FROM_PHOTO);
  return [30*p.x/p.z-15,30*p.y/p.z-15];
}
const icons=[
  [1123,419],[1188,526],[1163,598],[1099,654],[1021,680],[946,657],
  [854,606],[745,562],[672,563],[585,588],[510,600],[430,580],
  [378,532],[356,470],[351,403],[366,338],[398,291],[453,244],
  [519,215],[584,221],[664,228],[739,213],[778,158],[822,113],
  [882,83],[961,99],[996,155],[1006,220],[1007,278],[1015,344],
];
const path=icons.map(([u,v])=>{const [x,z]=point(u,v);return new THREE.Vector3(x,0,z)});
export const SPACE_POSES=path.map((position,index)=>{
  const delta=path[(index+1)%30].clone().sub(path[(index+29)%30]);
  const tangent=new THREE.Vector2(delta.x,delta.z).normalize();
  return {position,index,tangent,outward:new THREE.Vector2(tangent.y,-tangent.x)};
});
export function spacePosition(index:number){return path[(index+30)%30].clone()}
export function crossingMidpoint(after:number,before:number) {
  return spacePosition(after).lerp(spacePosition(before),0.5);
}
export const PLOT_SPOTS: Record<HotelId,[number,number]>={
  lagoon_huts:point(459,474),mango_grove:point(750,292),ember_lodge:point(991,565),
  driftwood_inn:point(998,51),lighthouse:point(1007,775),harbour_heights:point(305,584),
  coral_terraces:point(532,103),shell_palace:point(687,143)
};
function landmark(u:number,v:number){const [x,z]=point(u,v);return {x,z}}
export const LANDMARK_ANCHORS={hangar:landmark(838,762),controlTower:landmark(910,166)};
type Pad=[number,number,number,number,number];
function pad(u:number,v:number,width:number,depth:number,yaw=0):Pad{
  return [...point(u,v),width,depth,yaw];
}
// Pads ordered by building stage. Last element is the leisure facility.
export const BUILDING_PADS:Record<HotelId,Pad[]>={
  lagoon_huts:[pad(544,492,3.2,3.2,-1.57),pad(548,383,2.75,3.65),pad(457,380,2.75,3.65),pad(547,294,3.7,2.65),pad(503,395,8.75,4.7,-1.57)],
  mango_grove:[pad(728,346,2.85,2.85,-.16),pad(823,351,1.95,3.2,-.18),pad(763,446,1.95,3.2,-.87),pad(650,427,1.95,3.2,.45),pad(635,323,1.95,3.2,-.16),pad(871,270,5.97,4.6,2.91)],
  ember_lodge:[pad(976,435,2.5,2.5),pad(878,490,2.35,2.35,.78),pad(1077,490,2.35,2.35,.78),pad(982,531,6.55,5.35,.82)],
  driftwood_inn:[pad(1105,99,2.95,2.95),pad(1148,146,2.2,2.2),pad(1070,59,2.15,2.15),pad(1104,171,8.75,5.1,-1.17)],
  lighthouse:[pad(1165,816,5.45,2.6),pad(1107,771,9.16,5.6)],
  harbour_heights:[pad(281,804,2.55,2.55),pad(388,806,2.55,2.55),pad(497,810,2.55,2.55),pad(293,697,2.55,2.55),pad(474,671,10.25,10.83,1.57)],
  coral_terraces:[pad(463,161,3.15,1.7,.25),pad(453,109,1.75,1.75,.25),pad(549,143,1.75,1.75,.25),pad(376,180,1.75,1.75,.25),pad(357,237,1.62,1.62,.25),pad(458,102,8.22,3.3,.25)],
  shell_palace:[pad(726,81,2.55,2.55,.49),pad(661,99,1.7,1.7,.49),pad(780,50,1.7,1.7,.49),pad(730,100,10.55,4.13,-2.73)]
};
export const TABLE_Y=-.22;
export const BOARD_THICKNESS=-TABLE_Y;
