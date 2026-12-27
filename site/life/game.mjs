import { randomInt } from 'node:crypto'

export function check(ok, message = 'That choice is no longer available.') {
  if (!ok) throw Object.assign(Error(message), { status: 400 })
}
const shuffle = (list) => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}
const money = (n) => (n ? '£' + n + ',000' : '£0')
export const stops = ['degree', 'wedding', 'fork', 'retire', 'bridge', 'mansion', 'cottage']
export const driver = (name, avatar, bot = false) => ({
  name,
  avatar,
  bot,
  pos: 0,
  cash: 3,
  loans: 0,
  policies: 0,
  kids: 0,
  assets: [],
  job: null,
  salary: null,
})
export function begin(g, b) {
  check(g.players.length >= 2)
  Object.assign(g, {
    jobs: shuffle(Object.keys(b.jobs).map(Number)),
    pay: shuffle(Object.keys(b.salaries).map(Number)),
    deck: shuffle(Object.keys(b.assets).map(Number)),
    log: [],
    turn: 0,
    round: 0,
    phase: 'opening',
    spin: null,
    entrants: g.players.map((_, i) => i),
    scores: {},
    notice: 'Highest spin goes first.',
  })
}
function note(g, msg) {
  g.notice = msg
  g.log.unshift(msg)
  g.log.length = Math.min(40, g.log.length)
}
// Only the backs (slot numbers) leave the server. Pair each with a different salary
// when there are fewer than three unclaimed jobs open to a non-graduate.
function chooseCareer(g, b, p, slot) {
  if (p.job != null) {
    g.jobs.push(p.job)
    g.pay.push(p.salary)
  }
  const eligible = g.jobs.filter((j) => p.degree || !b.jobs[j].degree).slice(0, 3)
  const job = eligible[slot % eligible.length]
  g.jobs = g.jobs.filter((j) => !eligible.includes(j)).concat(eligible.filter((j) => j !== job))
  p.job = job
  if (b.nodes[p.pos].kind === 'degree') {
    g.phase = 'salary'
    return
  }
  p.salary = g.pay.splice(slot, 1)[0]
  g.pay.push(...g.pay.splice(0, 2))
  g.phase = p.pos ? 'end' : 'move'
  note(g, p.name + ' drew ' + b.jobs[job].name + ' and ' + money(b.salaries[p.salary].v) + ' per turn.')
}
const total = (g, key) => g.players.reduce((n, p) => n + p[key], 0)
function advance(g, p) {
  check(!p.retired && p.loans < 4 && total(g, 'loans') < 12)
  p.cash += 20
  p.loans++
}
function cottage(g, b, p) {
  p.finish = 'Cottage'
  p.pos = b.cottage
  note(g, p.name + ' moved to the Country Cottage.')
}
function bill(g, b, p, value, to) {
  if (to === p) {
    note(g, p.name + ' owns this career. No charge.')
    return
  }
  const old = p.loans
  while (!p.retired && p.cash < value && p.loans < 4 && total(g, 'loans') < 12) advance(g, p)
  const paid = Math.min(value, p.cash)
  p.cash -= paid
  if (to) to.cash += paid
  note(
    g,
    p.name +
      ' paid ' +
      money(paid) +
      (to ? ' to ' + to.name : ' to the bank') +
      '.' +
      (old < p.loans ? ' Borrowed ' + money(20 * (p.loans - old)) + '.' : '') +
      (paid < value ? ' Remaining debt waived.' : ''),
  )
  if (p.retired && !p.finish && !p.cash) cottage(g, b, p)
}
function earn(g, p, n) {
  p.cash += n
  note(g, p.name + ' collected ' + money(n) + '.')
}
function gifts(g, b, p, n) {
  if (n) for (const q of g.players) if (q !== p) bill(g, b, q, n, p)
  note(g, p.name + (n ? ' received gifts of up to ' + money(n) + ' each.' : ' received no gifts.'))
}
function next(g, b) {
  if (g.players.every((q) => q.finish)) {
    const high = Math.max(...g.players.map((q) => q.cash))
    g.winners = g.players.flatMap((q, i) => (q.cash === high ? [i] : []))
    g.phase = 'finished'
    return
  }
  let p
  do {
    g.turn = (g.turn + 1) % g.players.length
    p = g.players[g.turn]
    if (!p.skip) break
    p.skip = false
    note(g, p.name + ' missed a turn.')
  } while (true)
  prepare(g, b, p)
}
function prepare(g, b, p) {
  g.round++
  g.bought = false
  g.flags = null
  g.route = null
  g.stake = 0
  if (p.finish) {
    g.phase = p.finish === 'Mansion' && p.cash >= 20 ? 'stake' : 'bet'
    note(g, p.name + ' is at the ' + p.finish + '.')
    return
  }
  if (!p.pos) {
    g.phase = 'start'
    return
  }
  g.phase = b.nodes[p.pos].kind === 'fork' ? 'route' : 'move'
  if (p.salary != null) earn(g, p, b.salaries[p.salary].v)
  else g.notice = p.retired ? 'Take the road to the Mansion.' : 'Finish your degree to choose your cards.'
}
function land(g, b, p, n) {
  g.phase = 'end'
  note(g, p.name + ' • ' + n.title)
  const { kind, v, target } = n
  switch (kind) {
    case 'cash':
      if (v < 0) bill(g, b, p, -v, target == null ? null : g.players.find((q) => q.job === Number(target)))
      else if (v) earn(g, p, v)
      break
    case 'degree':
      p.degree = true
      g.phase = 'career'
      break
    case 'wedding':
      p.married = true
      g.phase = 'wedding'
      break
    case 'fork':
      g.notice = 'Pick a road at the start of your next turn.'
      break
    case 'baby':
      p.kids += Number(target)
      gifts(g, b, p, v)
      break
    case 'gifts':
      gifts(g, b, p, v)
      break
    case 'job':
      g.phase = 'career'
      break
    case 'tax':
    case 'casino':
      g.phase = kind
      break
    case 'offer':
      if (g.deck.length) g.phase = kind
      break
    case 'skip':
      p.skip = true
      g.notice = 'Miss your next turn, including salary.'
      break
    case 'kids':
      bill(
        g,
        b,
        p,
        v * p.kids,
        g.players.find((q) => q.job === Number(target)),
      )
      break
    case 'assets':
      bill(g, b, p, v * p.assets.length)
      break
    case 'sue':
      if (g.players.some((q) => q !== p && !q.retired)) g.phase = kind
      else g.notice = 'No eligible rivals.'
      break
    case 'shield':
      if (p.assets.some((a) => b.assets[a].key === target)) g.phase = kind
      else bill(g, b, p, v)
      break
    case 'rent':
      if (g.players.some((q) => q !== p && q.assets.some((a) => b.assets[a].key === target))) g.phase = kind
      else bill(g, b, p, v)
      break
    case 'redeem':
      if (p.policies) {
        p.policies--
        earn(g, p, v)
      }
      break
    case 'debt':
      if (p.assets.length) g.phase = kind
      break
    case 'steal':
      if (g.players.some((q) => q !== p && q.policies)) g.phase = kind
      break
    case 'swap':
      if (p.assets.length && g.players.some((q) => q !== p && q.assets.length)) g.phase = kind
      break
    case 'retire': {
      const net = 50 * (p.policies - p.loans) + 25 * p.kids
      g.pay.push(p.salary)
      p.salary = null
      p.retired = true
      p.cash = Math.max(0, p.cash + net)
      note(
        g,
        p.name +
          ' retired with ' +
          p.kids +
          ' children, ' +
          p.policies +
          ' policies and ' +
          p.loans +
          ' loans. ' +
          (net < 0 ? '−' : '+') +
          money(Math.abs(net)),
      )
      p.loans = p.policies = 0
      if (!p.cash) cottage(g, b, p)
      break
    }
    case 'bridge': {
      const poor = g.players.reduce((a, q) => (a.cash <= q.cash ? a : q), p)
      if (poor === p) earn(g, p, 50)
      else bill(g, b, p, 50, poor)
      break
    }
    case 'mansion':
      if (!g.players.some((q) => q.finish === 'Mansion')) earn(g, p, 200)
      p.finish = 'Mansion'
      break
  }
  if (g.players.every((q) => q.finish)) next(g, b)
}
function travel(g, b, p, steps) {
  const path = [p.pos]
  do {
    const n = b.nodes[p.pos]
    p.pos = n.next[path.length === 1 ? g.route || 0 : 0]
    path.push(p.pos)
    if (stops.includes(b.nodes[p.pos].kind)) break
    steps--
  } while (steps > 0 || g.players.some((q) => q !== p && q.pos === p.pos))
  g.spin.path = path
  land(g, b, p, b.nodes[p.pos])
}

export const actor = (g) => g.trade?.buyer ?? g.turn
export function choices(g, b) {
  const p = g.players[g.turn],
    options = []
  const add = (key, label, detail = '', type = '') => options.push({ key: String(key), label, detail, type })
  const rival = (fn) =>
    g.players.forEach((q, i) => {
      if (q !== p && fn(q)) add(i, q.name, '', 'player')
    })
  const n = b.nodes[p.pos]
  switch (g.phase) {
    case 'opening':
    case 'move':
    case 'tax':
    case 'wedding':
    case 'bet':
      add('spin', 'Spin')
      break
    case 'start':
      add(1, 'Career', 'Pick a face-down card', 'career')
      if (p.cash >= 20 || (p.loans < 4 && total(g, 'loans') < 12))
        add(0, 'University', '£20,000 • Graduate first', 'degree')
      break
    case 'route':
      n.next.forEach((id, i) => {
        let length = 1,
          end = b.nodes[id]
        while (!stops.includes(end.kind)) {
          length++
          end = b.nodes[end.next[0]]
        }
        add(i, b.nodes[id].title, length + ' spaces to ' + end.title, 'route')
      })
      break
    case 'career':
      for (let i = 0; i < 3; i++) add('pick-' + i, 'Career card ' + (i + 1), '', 'blind')
      break
    case 'salary':
      g.pay
        .slice(0, 3)
        .forEach((id) => add(id, money(b.salaries[id].v), 'Tax ' + money(b.salaries[id].tax), 'salary'))
      break
    case 'casino':
      add('keep', 'Keep £20,000')
      add('risk', 'Play for ' + money(n.v))
      break
    case 'stake':
      for (const s of [20, 50, 100]) if (p.cash >= s) add(s, money(s), 'Win ' + money(s * 5))
      break
    case 'offer':
      if (p.cash >= n.v) add('buy', 'Buy for ' + money(n.v))
      add('pass', 'Pass')
      break
    case 'sue':
      rival((q) => !q.retired)
      break
    case 'rent':
      rival((q) => q.assets.some((a) => b.assets[a].key === n.target))
      break
    case 'steal':
      rival((q) => q.policies)
      break
    case 'swap':
    case 'shield':
    case 'debt':
      for (const id of p.assets) {
        const a = b.assets[id]
        if (g.phase === 'shield' && a.key !== n.target) continue
        if (g.phase === 'swap') {
          g.players.forEach((q, i) => {
            if (q !== p)
              for (const other of q.assets)
                add([id, i, other].join('-'), a.name + ' → ' + b.assets[other].name, q.name)
          })
        } else add(id, 'Use ' + a.name, 'Worth ' + money(a.value))
      }
      if (g.phase === 'shield') add('pay', 'Pay ' + money(n.v))
      break
    case 'trade':
      add('yes', 'Accept')
      add('no', 'Decline')
      break
    case 'end':
      add('end', 'End turn')
      break
  }
  return options
}
function changeAsset(p, q, id) {
  if (id === 'policy') {
    p.policies--
    q.policies++
  } else {
    p.assets.splice(p.assets.indexOf(id), 1)
    q.assets.push(id)
  }
}
export function play(g, b, input, roll = () => 1 + randomInt(10)) {
  const p = g.players[g.turn],
    n = b.nodes[p.pos],
    k = input.key,
    id = Number(k)
  check(!['lobby', 'finished'].includes(g.phase))
  if (['borrow', 'repay', 'insure', 'sell', 'trade'].includes(k)) {
    check(!['opening', 'trade'].includes(g.phase))
    if (k === 'borrow') advance(g, p)
    if (k === 'repay') {
      check(p.loans && p.cash >= 25)
      p.loans--
      p.cash -= 25
    }
    if (k === 'insure') {
      check(!p.retired && g.phase === 'end' && !g.bought && p.cash >= 25 && total(g, 'policies') < 30)
      p.policies++
      p.cash -= 25
      g.bought = true
    }
    if (k === 'sell' || k === 'trade') {
      check(!['shield', 'debt', 'swap'].includes(g.phase), 'Resolve the current card first.')
      const { asset, buyer, price } = input
      check(asset === 'policy' ? p.policies : p.assets.includes(asset))
      if (k === 'sell') {
        if (asset === 'policy') {
          p.policies--
          p.cash += 15
        } else {
          p.assets.splice(p.assets.indexOf(asset), 1)
          p.cash += b.assets[asset].value
          g.deck.push(asset)
        }
      } else {
        const q = g.players[buyer]
        check(
          Number.isInteger(buyer) &&
            q &&
            p !== q &&
            !q.retired &&
            Number.isInteger(price) &&
            price > 0 &&
            price <= q.cash,
        )
        g.trade = { buyer, asset, price, phase: g.phase }
        g.phase = 'trade'
      }
    }
    return
  }
  check(choices(g, b).some((c) => c.key === k))
  if (k === 'spin') {
    const value = roll()
    g.spin = { value, player: g.turn, id: (g.spin?.id || 0) + 1, kind: g.phase }
    if (g.phase === 'opening') {
      g.scores[g.turn] = value
      const pending = g.entrants.find((i) => !g.scores[i])
      if (pending != null) {
        g.turn = pending
        return
      }
      const high = Math.max(...Object.values(g.scores))
      g.entrants = g.entrants.filter((i) => g.scores[i] === high)
      g.turn = g.entrants[0]
      if (g.entrants.length > 1) {
        g.scores = {}
        note(g, 'Tied for first. Spin again.')
      } else {
        note(g, g.players[g.turn].name + ' starts with ' + high + '.')
        prepare(g, b, g.players[g.turn])
      }
    } else if (g.phase === 'move') travel(g, b, p, value)
    else {
      g.phase = 'end'
      if (g.spin.kind === 'wedding') gifts(g, b, p, value <= 3 ? 4 : value <= 6 ? 2 : 0)
      else if (g.spin.kind === 'tax') {
        const q = g.players.find((q) => q.job === value - 1 && q.salary != null)
        if (q) bill(g, b, q, b.salaries[q.salary].tax)
        else note(g, 'No taxable ' + b.jobs[value - 1].name + '.')
      } else {
        const f = input.flags
        check(
          Array.isArray(f) &&
            f.length === 2 &&
            f[0] !== f[1] &&
            f.every((x) => Number.isInteger(x) && x >= 1 && x <= 10),
        )
        g.flags = f
        p.cash -= g.stake
        if (f.includes(value)) earn(g, p, g.stake ? 5 * g.stake : p.finish ? 50 : n.v)
        else note(g, 'Missed ' + f.join(' and ') + '. No payout.')
      }
    }
    return
  }
  switch (g.phase) {
    case 'start':
      if (id === 0) {
        bill(g, b, p, 20)
        g.notice = 'Tuition paid. Stop at Career choice to graduate.'
      }
      g.route = id
      g.phase = id === 0 ? 'move' : 'career'
      break
    case 'route':
      g.route = id
      g.phase = 'move'
      g.notice = b.nodes[n.next[id]].title + ' road selected.'
      break
    case 'career':
      chooseCareer(g, b, p, Number(k.slice(5)))
      break
    case 'salary':
      g.pay.splice(g.pay.indexOf(id), 1)
      g.pay.push(...g.pay.splice(0, 2))
      p.salary = id
      g.phase = 'end'
      note(g, p.name + ' chose ' + b.jobs[p.job].name + ' and ' + money(b.salaries[id].v) + '.')
      break
    case 'offer':
      if (k === 'buy') {
        p.cash -= n.v
        p.assets.push(g.deck.shift())
      } else g.deck.push(g.deck.shift())
      g.phase = 'end'
      break
    case 'casino':
      if (k === 'keep') {
        earn(g, p, 20)
        g.phase = 'end'
      } else g.phase = 'bet'
      break
    case 'stake':
      g.stake = id
      g.phase = 'bet'
      break
    case 'sue':
      bill(g, b, g.players[id], n.v, p)
      g.phase = 'end'
      break
    case 'rent':
      bill(g, b, p, n.v, g.players[id])
      g.phase = 'end'
      break
    case 'steal': {
      const count = Math.min(2, g.players[id].policies)
      g.players[id].policies -= count
      p.policies += count
      g.phase = 'end'
      break
    }
    case 'swap': {
      const [a, i, c] = k.split('-').map(Number)
      changeAsset(p, g.players[i], a)
      changeAsset(g.players[i], p, c)
      g.phase = 'end'
      break
    }
    case 'shield':
    case 'debt':
      if (k === 'pay') bill(g, b, p, n.v)
      else {
        p.assets.splice(p.assets.indexOf(id), 1)
        g.deck.push(id)
      }
      g.phase = 'end'
      break
    case 'trade': {
      const { buyer, price, asset, phase } = g.trade,
        q = g.players[buyer]
      if (k === 'yes') {
        changeAsset(p, q, asset)
        q.cash -= price
        p.cash += price
      }
      g.phase = phase
      g.trade = null
      note(g, q.name + (k === 'yes' ? ' accepted' : ' declined') + ' the offer.')
      break
    }
    case 'end':
      next(g, b)
      break
  }
}

export function bot(g, b) {
  const p = g.players[actor(g)],
    opts = choices(g, b)
  if (g.phase === 'end' && p.loans && p.cash >= 25) return { key: 'repay' }
  if (g.phase === 'end' && !p.retired && !g.bought && p.cash >= 40 && total(g, 'policies') < 30)
    return { key: 'insure' }
  if (g.phase === 'salary') opts.sort((x, y) => b.salaries[y.key].v - b.salaries[x.key].v)
  if (['start', 'route', 'casino', 'career'].includes(g.phase)) shuffle(opts)
  if (
    g.phase === 'trade' &&
    g.trade.price > (g.trade.asset === 'policy' ? 25 : b.assets[g.trade.asset].value)
  )
    opts.reverse()
  return { key: opts[0].key, flags: shuffle(Array.from({ length: 10 }, (_, i) => 1 + i)).slice(0, 2) }
}
