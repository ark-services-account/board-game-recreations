import type { Stock } from './shared.ts';

type Edge = 'lowPrice' | 'highPrice' | 'lowMomentum' | 'highMomentum' | 'furthest';
type Target = 'random' | 'all' | 'positive' | 'negative' | 'zero' | 'oneZero' | 'stretched' | 'quiet' | Edge;
type Move = number | 'one' | 'two' | 'sign' | 'recover';
type Card = [title: string, target: Target, moves: Move[]];

const cards: Card[] = [
  ["Flagship product sells out","random",[2]],
  ["Three-year supply deal signed","random",[2]],
  ["Pilot scheme goes national","random",[2]],
  ["Big retailer adds a new supplier","random",[1]],
  ["Factory hits a production record","random",[1]],
  ["Popular subscription service renews early","random",[1]],
  ["New distribution centre opens ahead of schedule","random",[1]],
  ["Independent tests name a clear winner","random",[2]],
  ["A redesigned product cuts warranty claims","random",[1]],
  ["Overseas launch beats forecasts","random",[2]],
  ["Major customer takes its work in-house","random",[-2]],
  ["Faulty batch recalled","random",[-2]],
  ["Factory inspection halts a production line","random",[-2]],
  ["Flagship launch slips another quarter","random",[-1]],
  ["Supplier demands payment up front","random",[-1]],
  ["Expensive advertising campaign falls flat","random",[-1]],
  ["Too much stock, too few buyers","random",[-1]],
  ["Key permit application rejected","random",[-2]],
  ["Unexpected repairs drain the budget","random",[-1]],
  ["Annual results miss even the lowest forecast","random",[-2]],
  ["Borrowing gets cheaper","all",[1]],
  ["Consumers loosen their purse strings","all",[1]],
  ["Shipping rates drop across major routes","all",[1]],
  ["Business investment rebounds","all",[1]],
  ["Energy prices ease","all",[1]],
  ["Trade agreement cuts customs delays","all",[1]],
  ["Banks reopen credit lines","all",[1]],
  ["Inflation cools for a third month","all",[1]],
  ["Export orders beat expectations","all",[1]],
  ["Wholesale costs fall ahead of peak season","all",[1]],
  ["Borrowing rates rise unexpectedly","all",[-1]],
  ["Households put big purchases on hold","all",[-1]],
  ["Freight bottleneck hits delivery schedules","all",[-1]],
  ["Energy bills jump","all",[-1]],
  ["Banks tighten lending standards","all",[-1]],
  ["Import duties rise at short notice","all",[-1]],
  ["Wholesale prices tick back up","all",[-1]],
  ["Commercial insurers raise premiums","all",[-1]],
  ["Big buyers delay next year’s orders","all",[-1]],
  ["Economic forecast revised down","all",[-1]],
  ["Two bidders, one contract","random",[2,-2]],
  ["Customers switch after a service outage","random",[-2,1]],
  ["A patent ruling reshapes the field","random",[2,-1]],
  ["Retail shelf space changes hands","random",[1,-1]],
  ["Experienced team jumps to a rival","random",[-1,1]],
  ["A rival’s price cut squeezes margins","random",[1,-2]],
  ["Buyers walk away from a long-term deal","random",[-2,1,1]],
  ["Industry standard picks a winner","random",[2,-1,-1]],
  ["Customers split their orders across suppliers","random",[-2,1,1]],
  ["Exclusive distribution agreement announced","random",[2,-1]],
  ["Two suppliers win places on a public framework","random",[1,1]],
  ["Shared freight route reopens","random",[1,1]],
  ["Joint venture clears its final hurdle","random",[1,1]],
  ["Common component fails safety checks","random",[-1,-1]],
  ["Storm damages a regional warehouse hub","random",[-1,-1]],
  ["Major buyer stretches its payment terms","random",[-1,-1]],
  ["Regional demand rebounds","random",[1,1,1]],
  ["Staff shortages spread across a supply chain","random",[-1,-1,-1]],
  ["A new trade route opens","random",[2,2]],
  ["A major distributor closes its doors","random",[-2,-2]],
  ["Bargain hunters pile in","lowPrice",[2]],
  ["Investors decide the sell-off went too far","lowPrice",[1]],
  ["A rescue lender restores confidence","lowPrice",[2]],
  ["The cheapest stock faces another downgrade","lowPrice",[-1]],
  ["Leading company raises its forecast","highPrice",[2]],
  ["Investors sell the market leader to bank gains","highPrice",[-1]],
  ["High expectations catch up with the favourite","highPrice",[-2]],
  ["Buyers shift from the favourite to the cheapest stock","highPrice",[-1,1]],
  ["Investors move into the market leader","highPrice",[1,-1]],
  ["Traders take another look at neglected shares","lowPrice",[1,1]],
  ["The rally gathers pace","highMomentum",[1]],
  ["Late orders rescue a rough round","lowMomentum",[2]],
  ["Analysts challenge the day’s biggest rally","highMomentum",[-2]],
  ["Bad news keeps coming for the weakest stock","lowMomentum",[-1]],
  ["Investors unwind the most crowded trades","highMomentum",[-1,1]],
  ["Buyers chase recent winners","positive",[1]],
  ["Dip buyers return before the close","negative",[1]],
  ["Quiet stocks draw late interest","zero",[1]],
  ["Investors cut exposure to struggling firms","negative",[-1]],
  ["Traders reduce risk before a major announcement","all",["one"]],
  ["Takeover bid lands minutes before closing","random",[3]],
  ["Expected takeover collapses","random",[-3]],
  ["Record order arrives from an unexpected buyer","random",[3]],
  ["Major customer enters administration","random",[-3]],
  ["Emergency financing deal goes through","lowPrice",[3]],
  ["Market favourite issues an emergency profit warning","highPrice",[-3]],
  ["A surprise breakthrough shakes up the market","random",[3,-1,-1]],
  ["Unexpected trade restrictions hit rivals unevenly","random",[-3,1,1]],
  ["Economic report sparks a buying rush","all",[2]],
  ["A sudden credit squeeze sparks broad selling","all",[-2]],
  ["Sales climb, but margins disappoint","random",["one"]],
  ["Divided analyst panel","random",[1,-1]],
  ["Rumour denied just before closing","furthest",["two"]],
  ["Trading calms after a choppy afternoon","stretched",["one"]],
  ["Both sides of the market dig in","all",["sign"]],
  ["Last-minute orders arrive in an otherwise quiet session","oneZero",[2]],
  ["Boardroom statement clears up uncertainty","lowMomentum",["recover"]],
  ["The market waits for tomorrow’s figures","quiet",[0]],
  ["Earnings reports match expectations","quiet",[0]],
  ["News conference postponed until after the bell","quiet",[0]],
];

export type NewsPace = 'standard' | 'calm' | 'volatile';
export const newsDeck = (pace: NewsPace = 'standard') => cards.map((_, index) => index).filter(index =>
  pace === 'calm' ? index !== 88 && index !== 89 : pace === 'volatile' ? index < 20 || index >= 80 || index % 2 === 0 : true);

export function resolveNews(index: number, stocks: Stock[], rng: (max: number) => number) {
  const [name, target, moves] = cards[index];
  const called = stocks.map(() => 0);
  const selected: number[] = [];
  const pool = stocks.map((_, i) => i);
  const toward = (n: number, steps: number) => n === 0 ? 0 : -Math.sign(n) * Math.min(steps, Math.abs(n));
  const assign = (i: number, move: Move) => {
    const n = stocks[i].momentum;
    if (move === 'recover' && n >= 0 || move === 'sign' && n === 0) return;
    selected.push(i);
    called[i] = typeof move === 'number' ? move : move === 'sign' ? Math.sign(n) : toward(n, move === 'one' ? 1 : 2);
  };
  const pick = (candidates: number[]) => candidates[rng(candidates.length)];
  const pop = (candidate: number) => pool.splice(pool.indexOf(candidate), 1);

  if (target === 'random') {
    for (const move of moves) {
      const candidate = pick(pool);
      pop(candidate);
      assign(candidate, move);
    }
  } else if (target === 'oneZero') {
    const candidates = pool.filter(i => stocks[i].momentum === 0);
    if (candidates.length) assign(pick(candidates), 2);
  } else if (target === 'all' || target === 'positive' || target === 'negative' || target === 'zero' || target === 'stretched') {
    stocks.forEach(({ momentum }, i) => {
      if (target === 'all' || target === 'positive' && momentum > 0 || target === 'negative' && momentum < 0 ||
          target === 'zero' && momentum === 0 || target === 'stretched' && Math.abs(momentum) >= 3) assign(i, moves[0]);
    });
  } else if (target !== 'quiet') {
    for (const [slot, move] of moves.entries()) {
      const high = target === 'furthest' || target.startsWith('high') && slot === 0;
      const values = pool.map(i => target.endsWith('Price') ? stocks[i].price
        : target === 'furthest' ? Math.abs(stocks[i].momentum) : stocks[i].momentum);
      const best = high ? Math.max(...values) : Math.min(...values);
      const candidate = pick(pool.filter((_, i) => values[i] === best));
      pop(candidate);
      assign(candidate, move);
    }
  }

  const applied = called.map((value, i) => Math.max(-4, Math.min(4, stocks[i].momentum + value)) - stocks[i].momentum);
  return { name, applied, called, selected };
}
