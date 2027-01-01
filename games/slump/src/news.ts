import { COMPANIES } from './shared.ts';
import type { News, Stock } from './shared.ts';
import { PRICE_TOP, TOP, moveTraveller, priceOf, stopOf } from './track.ts';

// The owner's 100-headline deck (traveller pegs), plus dividend, price-peg and reset stories. On a traveller card each
// +N or −N moves that company's traveller N rows; on a price card it moves the price peg N rows (£10 each); on a dividend
// card it is pounds per share. "Momentum" is how many rows a traveller sits above (or below) its price peg right now.
type Edge = 'lowPrice' | 'highPrice' | 'lowMomentum' | 'highMomentum' | 'furthest';
type Target = 'random' | 'all' | 'positive' | 'negative' | 'zero' | 'oneZero' | 'stretched' | 'quiet' | 'landed' | 'reset' | 'resetAll' | Edge;
type Move = number | 'one' | 'two' | 'sign' | 'recover' | 'fifth';
export type Effect = 'peg' | 'price' | 'pay';
type Card = [title: string, target: Target, moves: Move[], effect?: Effect];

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
  // Dividends: paid straight away to everyone holding the company's shares.
  ["Company pays out a special dividend","landed",[10],"pay"],
  ["Bumper dividend: shareholders receive 20% of the share price","landed",["fifth"],"pay"],
  ["Record profits: the board declares a special dividend","landed",[15],"pay"],
  ["Interim dividend paid early","landed",[5],"pay"],
  ["Asset sale returns cash to shareholders","landed",[20],"pay"],
  ["Good harvest season: every company pays a dividend","all",[5],"pay"],
  ["Tax rebate shared out with investors","all",[5],"pay"],
  ["Year-end bonanza: every company pays £10 a share","all",[10],"pay"],
  ["Two boards raise their payouts","random",[10,10],"pay"],
  ["Surprise payout from a forgotten subsidiary","random",[15],"pay"],
  ["Share buyback cash handed back to holders","random",[10],"pay"],
  ["Insurance claims settle in shareholders’ favour","random",[5,5,5],"pay"],
  ["Court awards record damages, and holders get the winnings","random",[20],"pay"],
  ["The market leader shares its success","highPrice",[15],"pay"],
  ["Recovery plan includes a goodwill payout","lowPrice",[10],"pay"],
  ["Rising stars reward loyal shareholders","positive",[5],"pay"],
  // Price pegs: the share price itself moves £10 a row, straight away.
  ["Credit rating upgraded","landed",[1],"price"],
  ["Credit rating downgraded","landed",[-1],"price"],
  ["Shares join the main market index","landed",[2],"price"],
  ["Accounting scandal uncovered","landed",[-2],"price"],
  ["Major contract win re-rates the shares","random",[1],"price"],
  ["Analysts lift their price target","random",[1],"price"],
  ["Strong half-year results","random",[1],"price"],
  ["Activist investor buys a big stake","random",[2],"price"],
  ["Profit warning knocks the share price","random",[-1],"price"],
  ["Chief executive resigns without warning","random",[-1],"price"],
  ["Write-down on a failed acquisition","random",[-1],"price"],
  ["Regulator opens an investigation","random",[-2],"price"],
  ["Merger talks lift two companies","random",[1,1],"price"],
  ["Fund manager swaps one holding for another","random",[1,-1],"price"],
  ["A rival’s breakthrough leaves another behind","random",[2,-1],"price"],
  ["Price war hurts two rivals","random",[-1,-1],"price"],
  ["Brokers upgrade three stocks","random",[1,1,1],"price"],
  ["Short sellers circle three companies","random",[-1,-1,-1],"price"],
  ["Interest rate cut lifts the whole market","all",[1],"price"],
  ["Bull market declared","all",[1],"price"],
  ["Recession fears drag every share price down","all",[-1],"price"],
  ["Market correction wipes out recent gains","all",[-1],"price"],
  ["Value investors pile into the cheapest stock","lowPrice",[2],"price"],
  ["The cheapest company sells new shares at a discount","lowPrice",[-1],"price"],
  ["The market leader joins a global index","highPrice",[1],"price"],
  ["Analysts call the market leader overpriced","highPrice",[-2],"price"],
  ["Investors rebalance: the leader slips, the laggard climbs","highPrice",[-1,1],"price"],
  ["Momentum traders lock in the biggest rally","highMomentum",[1],"price"],
  ["The weakest performer is marked down","lowMomentum",[-1],"price"],
  ["Climbing companies are re-rated","positive",[1],"price"],
  ["Struggling companies are marked down","negative",[-1],"price"],
  ["Steady performers win quiet confidence","zero",[1],"price"],
  // Resets.
  ["Financial trouble: traveller sent back to its price peg","reset",[0]],
  ["Trading halted across the floor: every traveller returns to its price peg","resetAll",[0]],
];

export const newsDeck = () => cards.map((_, index) => index);
export const cardCount = cards.length;
export const cardTitle = (index: number) => cards[index][0];
export const cardEffect = (index: number): Effect => cards[index][3] ?? 'peg';

const momentum = (stock: Stock) => stock.traveller - stopOf(stock.price);
const rows = (n: number) => Math.abs(n) + (Math.abs(n) === 1 ? ' row' : ' rows');

/**
 * Applies card `index` to `stocks`. `company` is the one whose traveller landed on the C.
 * Traveller cards move travellers (slumps and C markers still count). Price cards move the price peg between £10 and £200;
 * a traveller sitting on the price peg moves with it, and one the price peg passes on the way up is carried along.
 * Dividend cards only report who pays: the game pays the holders.
 */
export function drawNews(index: number, company: number, stocks: Stock[], rng: (max: number) => number): News {
  const [title, target, moves, effect = 'peg'] = cards[index];
  const steps = stocks.map(() => 0);
  const resets = new Set<number>();
  const pool = stocks.map((_, i) => i);
  const toward = (n: number, size: number) => n === 0 ? 0 : -Math.sign(n) * Math.min(size, Math.abs(n));
  const assign = (i: number, move: Move) => {
    const n = momentum(stocks[i]);
    if (move === 'fifth') { steps[i] = Math.max(1, Math.floor(stocks[i].price / 5)); return; }
    if (move === 'recover' && n >= 0 || move === 'sign' && n === 0) return;
    steps[i] = typeof move === 'number' ? move : move === 'sign' ? Math.sign(n) : toward(n, move === 'one' ? 1 : 2);
  };
  const pick = (candidates: number[]) => candidates[rng(candidates.length)];
  const pop = (candidate: number) => pool.splice(pool.indexOf(candidate), 1);
  const news: News = { card: index, title, text: '', moves: [] };

  if (target === 'landed') assign(company, moves[0]);
  else if (target === 'reset') resets.add(company);
  else if (target === 'resetAll') pool.forEach(i => resets.add(i));
  else if (target === 'random') {
    for (const move of moves) {
      const candidate = pick(pool);
      pop(candidate);
      assign(candidate, move);
    }
  } else if (target === 'oneZero') {
    const candidates = pool.filter(i => momentum(stocks[i]) === 0);
    if (candidates.length) assign(pick(candidates), 2);
  } else if (target === 'all' || target === 'positive' || target === 'negative' || target === 'zero' || target === 'stretched') {
    stocks.forEach((stock, i) => {
      const n = momentum(stock);
      if (target === 'all' || target === 'positive' && n > 0 || target === 'negative' && n < 0 ||
          target === 'zero' && n === 0 || target === 'stretched' && Math.abs(n) >= 3) assign(i, moves[0]);
    });
  } else if (target !== 'quiet') {
    for (const [slot, move] of moves.entries()) {
      const high = target === 'furthest' || target.startsWith('high') && slot === 0;
      const values = pool.map(i => target.endsWith('Price') ? stocks[i].price
        : target === 'furthest' ? Math.abs(momentum(stocks[i])) : momentum(stocks[i]));
      const best = high ? Math.max(...values) : Math.min(...values);
      const candidate = pick(pool.filter((_, i) => values[i] === best));
      pop(candidate);
      assign(candidate, move);
    }
  }

  const parts: string[] = [];
  if (effect === 'pay') {
    const bonuses = steps.flatMap((amount, i) => amount > 0 ? [{ company: i, amount }] : []);
    news.bonuses = bonuses;
    for (const { company: i, amount } of bonuses) parts.push(COMPANIES[i].name + ' pays £' + amount + ' per certificate');
    news.text = parts.length ? parts.join('; ') + ' to everyone holding it.' : 'Nobody pays out this time.';
    return news;
  }
  if (effect === 'price') {
    const prices: NonNullable<News['prices']> = [];
    news.prices = prices;
    stocks.forEach((stock, i) => {
      if (!steps[i]) return;
      const from = stopOf(stock.price);
      const to = Math.max(1, Math.min(PRICE_TOP, from + steps[i]));
      if (to === from) return;
      const ride = steps[i] > 0 ? Math.max(stock.traveller, to) : stock.traveller === from ? to : stock.traveller;
      stock.price = priceOf(to);
      const carried = ride !== stock.traveller ? ride : undefined;
      if (carried !== undefined) stock.traveller = carried;
      prices.push({ company: i, from, to, ...(carried !== undefined ? { carried } : {}) });
      parts.push(COMPANIES[i].name + ': price peg ' + (to > from ? 'up ' : 'down ') + rows(to - from) +
        ' (£' + priceOf(from) + ' → £' + priceOf(to) + ')' + (carried !== undefined ? ', traveller carried with it' : ''));
    });
    news.text = parts.length ? parts.join('; ') + '.' : 'No pegs move.';
    return news;
  }
  stocks.forEach((stock, i) => {
    const from = stock.traveller;
    if (from === TOP) return;
    if (resets.has(i)) {
      const to = stopOf(stock.price);
      if (to === from) return;
      stock.traveller = to;
      news.moves.push({ company: i, from, to, slump: false, reset: true });
      parts.push(COMPANIES[i].name + ': traveller peg back to its price peg');
      return;
    }
    if (!steps[i]) return;
    const { to, slump, jump } = moveTraveller(from, steps[i]);
    stock.traveller = to;
    news.moves.push({ company: i, from, to, slump, ...(jump !== undefined ? { jump } : {}) });
    parts.push(COMPANIES[i].name + ': traveller peg ' + (steps[i] > 0 ? 'up ' : 'down ') + rows(steps[i]) +
      (slump ? ', hit a slump and fell 6 more' : jump !== undefined ? ', landed on a C and shot up to the market news row' : ''));
  });
  news.text = parts.length ? parts.join('; ') + '.' : 'No pegs move.';
  return news;
}
