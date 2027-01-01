import { COMPANIES } from './shared.ts';
import { LAST_ROW, NEWS_ROW, PAR, TRACK, isNews, isSlump } from './track.ts';

// One lane is one world unit. The print uses hundredths of a unit.
// The two outer scales each occupy about one lane on the photographed board.
export const WIDTH = 8.1;
export const ROW = .6;
export const HEAD = 1.22;
export const FOOT = .42;
export const LENGTH = HEAD + ROW * (LAST_ROW + 1) + FOOT;
export const laneX = (i: number) => i - (COMPANIES.length - 1) / 2;
export const stopZ = (stop: number) => -LENGTH / 2 + HEAD +
  (LAST_ROW - stop + .5) * ROW + Math.max(0, stop - LAST_ROW) * (ROW - FOOT) / 2;

const ink = '#212124';
const cream = '#f6efdb';
const strips = ['#cf4148', '#323234', '#eee8da', '#eda780', '#5585bd', '#f3d556'];
const w = Math.round(WIDTH * 100);
const h = Math.round(LENGTH * 100);
const start = Math.round(HEAD * 100);
const end = h - Math.round(FOOT * 100);
const rows = Array.from({ length: LAST_ROW + 1 }, (_, i) => LAST_ROW - i);
const centre = (stop: number) => Math.round((stopZ(stop) + LENGTH / 2) * 100);

function scale(left: boolean) {
  const x = left ? 60 : w - 60;
  return '<g class="labels">' + rows.map(stop => {
    const y = centre(stop);
    const label = TRACK[stop];
    if (stop === PAR) {
      return `<text x="${x + (left ? -39 : 39)}" y="${y + 8}" font-size="24" textLength="33" lengthAdjust="spacingAndGlyphs" font-weight="bold">PAR</text>
        <text x="${x + (left ? 17 : -17)}" y="${y + 18}" font-size="52" textLength="72" lengthAdjust="spacingAndGlyphs">100</text>`;
    }
    if (stop === NEWS_ROW || stop === 0 || isSlump(stop)) {
      const size = stop === NEWS_ROW ? 27 : stop === 0 ? 34 : 40;
      return `<text x="${x}" y="${y + size * .34}" font-size="${size}" textLength="103" lengthAdjust="spacingAndGlyphs" font-weight="bold">${stop === NEWS_ROW ? 'CONTINGENCIES' : label.toUpperCase()}</text>`;
    }
    const percent = label.endsWith('%');
    const length = label.length === 2 ? 51 : 77;
    return `<text x="${x}" y="${y + 18}" font-size="52" textLength="${length}" lengthAdjust="spacingAndGlyphs">${percent ? label.slice(0, -1) + '<tspan font-size="40">%</tspan>' : label}</text>`;
  }).join('') + '</g>';
}

function lane(i: number) {
  const mark = i === 1 ? cream : ink;
  const x = Math.round(w / 2 + laneX(i) * 100);
  const letter = COMPANIES[i].letter;
  return `<g transform="translate(${x} 0)">
    <rect x="-33" y="${start}" width="66" height="${end - start}" fill="${strips[i]}" stroke="${ink}" stroke-width="2"/>
    <g font-size="33" font-weight="bold"><text y="113">${letter}</text><text y="${h - 10}">${letter}</text></g>
    ${rows.filter(stop => stop !== 0).map(stop => {
      const slump = isSlump(stop);
      const news = isNews(stop);
      return `<g transform="translate(0 ${centre(stop)})" class="cell${slump ? ' slump' : news ? ' news' : ''}">
        ${slump ? `<path fill="${mark}" d="M-25 -20h9v27h5l-10 14-10-14h6zM16 -20h9v27h5L20 21 10 7h6z"/>` : ''}
        ${news ? `<path class="c-mark" d="M15 -14a20 20 0 1 0 0 28" fill="none" stroke="${mark}" stroke-width="10"/>` : ''}
        <circle r="6.6" fill="#18171a" stroke="#fff4db" stroke-opacity=".72" stroke-width="1.6"/>
      </g>`;
    }).join('')}
  </g>`;
}

// Both renderers use the same drawing, including the blank bankruptcy row, fold and binding.
export const boardPrint = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}"
  viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" text-anchor="middle" font-weight="400" font-family="Arial, sans-serif" fill="${ink}">
  <rect width="${w}" height="${h}" fill="#add29b"/>
  <rect width="${w}" height="80" fill="#29292b"/>
  <g fill="${cream}" font-weight="bold">
    <text class="board-title" x="${w / 2}" y="69" font-size="82" stroke="${cream}" stroke-width="2" textLength="568" lengthAdjust="spacingAndGlyphs">FLUTTER</text>
    <g font-size="13" letter-spacing="2">
      <text x="60" y="35">PAT. APP.</text><text x="60" y="52">FOR</text>
      <text x="${w - 60}" y="35">TRADE</text><text x="${w - 60}" y="52">MARK</text>
    </g>
  </g>
  ${COMPANIES.map((_, i) => lane(i)).join('')}
  ${rows.map(stop => {
    const y = centre(stop) - ROW * 50;
    const weight = stop === PAR || stop === PAR + 1 ? 4 : 2;
    return `<path stroke="${ink}" stroke-width="${weight}" d="M0 ${y}h${w}"/><path stroke="${cream}" stroke-width="${weight / 2}" d="M222 ${y}h66"/>`;
  }).join('')}
  <path stroke="${ink}" stroke-width="2" d="M0 ${end}h${w}"/>
  ${scale(true)}${scale(false)}
  <path stroke="#493f37" stroke-opacity=".42" stroke-width="4" d="M0 ${h / 2}h${w}"/>
  <path stroke="${cream}" stroke-opacity=".6" stroke-width="2" d="M0 ${h / 2 + 3}h${w}"/>
  <rect width="${w}" height="${h}" stroke="${ink}" stroke-width="5" fill="none"/>
</svg>`;
