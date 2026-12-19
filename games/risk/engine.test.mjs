import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

if (!existsSync(new URL('./edition/edition.mjs', import.meta.url))) {
  test.skip('Engine integration tests require the private edition mount', () => {})
} else {
  const { start, act, botAction, actor, progress } = await import('./engine.mjs')
  const { names, links, regions, missions, goals, crossings } = await import('./edition/edition.mjs')
  const seats = (count) => Array.from({ length: count }, (_, color) => ({ name: String(color), color }))
  function claimAll(g) {
    while (g.claiming) act(g, g.turn, { type: 'claim', to: g.board.findIndex((t) => t.owner === -1) })
  }
  test('all units start in reserve and only the active player can claim vacant land', () => {
    const g = start(seats(2), 'quick')
    assert.ok(g.board.every((t) => t.n === 0 && t.owner === -1))
    assert.equal(g.players[0].reserve, 40)
    rejects(g, { type: 'claim', to: 0 }, 1)
    act(g, 0, { type: 'claim', to: 0 })
    assert.equal(g.players[0].reserve, 39)
    rejects(g, { type: 'claim', to: 0 })
    claimAll(g)
    assert.equal(progress(g, 0), 87)
    for (const [i, j] of crossings) assert.ok(links[i].includes(j), i + ' to ' + j)
  })
  function game(count = 3, mode = 'world') {
    const g = start(seats(count), mode)
    if (mode === 'mission') g.players.forEach((_, i) => act(g, i, { type: 'choose', slot: i % 5 }))
    claimAll(g)
    for (const [i, p] of g.players.entries()) {
      const allocation = g.board.map(() => 0)
      allocation[g.board.findIndex((t) => t.owner === i)] = p.reserve
      act(g, i, { type: 'muster', allocation })
    }
    return g
  }
  const apply = (g, action) => act(g, actor(g), action)
  const next = { type: 'next' }
  function rejects(g, action, seat = g.turn) {
    const before = structuredClone(g)
    assert.throws(() => act(g, seat, action))
    assert.deepEqual(g, before)
  }
  function rig(g, count) {
    g.phase = 'deploy'
    g.winner = null
    g.left = 3
    g.board = names.map((_, i) => ({ owner: i < count ? 0 : 1, n: 1 }))
    return g
  }
  function pending(g, from, to, defender) {
    g.phase = 'move'
    g.battle = { from, to, defender }
    g.minMove = 3
    g.board[from] = { owner: g.turn, n: 5 }
    g.board[to] = { owner: g.turn, n: 0 }
  }

  test('edition has a connected symmetric map, complete regions and distinct objectives', () => {
    assert.equal(names.length, 42)
    assert.equal(new Set(missions).size, 22)
    assert.equal(goals.length, missions.length)
    assert.deepEqual(
      regions.flatMap((r) => r.ids).sort((a, b) => a - b),
      names.map((_, i) => i),
    )
    const found = new Set([0])
    for (const i of found) {
      assert.equal(links[i].length, new Set(links[i]).size)
      for (const j of links[i]) {
        assert.notEqual(i, j)
        assert.ok(links[j].includes(i))
        found.add(j)
      }
    }
    assert.equal(found.size, names.length)
  })

  test('setup by seat count, private missions, cards and initial income', () => {
    assert.throws(() => game(1))
    assert.throws(() => game(7))
    assert.throws(() => game(3, 'invalid'))
    assert.throws(() => start([{ color: 0 }, { color: 0 }], 'world'))
    for (let count = 2; count <= 6; count++) {
      const g = game(count, 'mission')
      assert.deepEqual(JSON.parse(JSON.stringify(g)), g)
      assert.equal(g.deck.length, 44)
      assert.equal(new Set(g.deck).size, 43)
      assert.equal(g.deck.filter((id) => id === -1).length, 2)
      g.players.forEach((p, i) => {
        const own = g.board.filter((t) => t.owner === i)
        assert.ok(Math.abs(own.length - 42 / count) < 1)
        assert.equal(
          own.reduce((sum, t) => sum + t.n, 0),
          50 - count * 5,
        )
        assert.ok(missions.includes(p.mission))
        const target = goals[missions.indexOf(p.mission)].color
        assert.ok(target == null || (target !== p.color && target < count))
      })
      const bonus = regions
        .filter((r) => r.ids.every((id) => !g.board[id].owner))
        .reduce((s, r) => s + r.bonus, 0)
      assert.equal(g.left, g.winner === 0 ? 0 : Math.max(3, Math.floor(Math.ceil(42 / count) / 3)) + bonus)
    }
  })

  test('five distinct blind choices and independent simultaneous deployment', () => {
    const g = start(seats(6), 'mission')
    const options = new Set()
    for (let slot = 0; slot < 5; slot++) {
      const copy = structuredClone(g)
      act(copy, 4, { type: 'choose', slot })
      options.add(copy.players[4].mission)
    }
    assert.equal(options.size, 5)
    for (const i of [4, 3, 5, 0, 2, 1]) {
      act(g, i, { type: 'choose', slot: 4 })
    }
    assert.ok([...options].filter((m) => goals[missions.indexOf(m)].color != null).length <= 1)
    claimAll(g)
    for (const i of [4, 3, 5, 0, 2, 1]) {
      const allocation = g.board.map(() => 0)
      allocation[g.board.findIndex((t) => t.owner !== i)] = g.players[i].reserve
      rejects(g, { type: 'muster', allocation }, i)
      allocation.fill(0)
      allocation[g.board.findIndex((t) => t.owner === i)] = g.players[i].reserve
      act(g, i, { type: 'muster', allocation })
    }
    assert.equal(new Set(g.players.map((p) => p.mission)).size, 6)
    assert.equal(g.phase, 'deploy')
    assert.equal(
      g.board.reduce((n, t) => n + t.n, 0),
      120,
    )
  })

  test('illegal actions are atomic, dice compare highest first with ties defending', () => {
    const g = rig(game(2), 1)
    const to = links[0][0]
    const deploy = { type: 'deploy', to: 0, n: g.left }
    rejects(g, deploy, 1)
    rejects(g, next)
    rejects(g, { ...deploy, to })
    rejects(g, { ...deploy, n: 1.5 })
    rejects(g, { ...deploy, n: g.left + 1 })
    apply(g, deploy)
    const attack = { type: 'attack', from: 0, to, n: 3 }
    rejects(g, { ...attack, to: '1' })
    rejects(g, { ...attack, to: links.findIndex((_, i) => i && !links[0].includes(i)) })
    rejects(g, { ...attack, n: 4 })
    g.board[0].n = 101
    g.board[to].n = 101
    for (let i = 0; i < 50; i++) {
      apply(g, attack)
      assert.equal(g.phase, 'defend')
      rejects(g, { type: 'defend', n: 1 }, 0)
      rejects(g, { type: 'defend', n: 3 }, 1)
      apply(g, { type: 'defend', n: 2 })
      const { red, blue, lostRed, lostBlue } = g.battle
      assert.equal(red.length, 3)
      assert.equal(blue.length, 2)
      for (const dice of [red, blue]) {
        assert.ok(dice.every((d) => d >= 1 && d <= 6))
        assert.deepEqual(
          dice,
          [...dice].sort((a, b) => b - a),
        )
      }
      assert.equal(lostRed, blue.filter((d, j) => d >= red[j]).length)
      assert.equal(lostRed + lostBlue, 2)
    }
    assert.equal(g.board[0].n + g.board[to].n, 102)
    assert.equal(g.players[0].stats.kills, g.players[1].stats.losses)
  })

  test('trade validation, one bonus, increasing awards and mandatory reductions', () => {
    const g = rig(game(2), 10)
    g.players[0].cards = [0, 3, 6, 1, 4, -1, 2, 5, 8]
    const trade = { type: 'trade', cards: [0, 1, 2] }
    const deploy = { type: 'deploy', to: 0, n: 1 }
    const left = g.left
    for (const cards of [
      [0, 0, 1],
      [1, 2, 3],
      [1, 2, 9],
      [0, 1],
    ])
      rejects(g, { ...trade, cards })
    rejects(g, deploy)
    apply(g, trade)
    assert.equal(g.board[0].n, 3)
    assert.equal(g.board[3].n, 1)
    rejects(g, deploy)
    apply(g, trade)
    assert.equal(g.left, left + 10)
    apply(g, deploy)
    assert.equal(g.discard.length, 6)
  })

  test('escalation across all seats and mixed symbols with two wilds', () => {
    const g = rig(game(2), 10)
    for (const [i, award] of [4, 6, 8, 10, 12, 15, 20, 25].entries()) {
      const to = g.turn ? 41 : 0
      const enemy = g.turn ? 0 : 12
      const initial = g.left
      g.players[g.turn].cards = i === 0 ? [-1, -1, enemy] : [enemy, enemy + 1, enemy + 2]
      apply(g, { type: 'trade', cards: [2, 0, 1] })
      assert.equal(g.left, initial + award)
      apply(g, { type: 'deploy', to, n: g.left })
      apply(g, next)
      apply(g, next)
    }
    assert.equal(g.trades, 8)
    assert.equal(g.deck.length, 44)
  })

  test('fortification must be adjacent and can complete a garrison mission', () => {
    const g = rig(game(3, 'mission'), 18)
    g.players[0].mission = missions[goals.findIndex((goal) => goal.min === 2)]
    g.phase = 'fortify'
    g.board.forEach((t) => {
      t.n = 2
    })
    const to = links[0][0]
    g.board[to].n = 1
    g.board[0].n = 3
    const action = { type: 'fortify', from: 0, to, n: 1 }
    rejects(g, { ...action, to: links.findIndex((_, id) => id && !links[0].includes(id)) })
    rejects(g, { ...action, to: links[0].find((id) => id >= 18) })
    apply(g, action)
    assert.equal(g.winner, 0)
  })

  test('occupation, defeated hand, one recycled card, seat skipping and fallback mission', () => {
    const g = rig(game(3, 'mission'), 21)
    g.players[0].mission = missions.at(-1)
    g.players[1].mission = missions[goals.findIndex((goal) => goal.color === 2)]
    g.players[2].cards = [0, 1, 2, 3]
    g.deck = []
    g.discard = [4]
    pending(g, 0, links[0][0], 2)
    rejects(g, next)
    for (const n of [2, 5, 1.2]) rejects(g, { type: 'move', n })
    apply(g, { type: 'move', n: 3 })
    assert.equal(g.board[0].n, 2)
    assert.equal(g.players[2].eliminatedBy, 0)
    assert.equal(g.players[1].mission, missions.at(-1))
    assert.deepEqual(g.players[0].cards, [0, 1, 2, 3])
    apply(g, next)
    rejects(g, { type: 'fortify', from: 0, to: links[0][0], n: 2 })
    apply(g, { type: 'fortify', from: 0, to: links[0][0], n: 1 })
    assert.deepEqual(g.players[0].cards, [0, 1, 2, 3, 4])
    assert.equal(g.turn, 1)
    apply(g, { type: 'deploy', to: 41, n: g.left })
    apply(g, next)
    apply(g, next)
    assert.equal(g.turn, 0)
    assert.equal(g.round, 2)
    rejects(g, { type: 'deploy', to: 0, n: 1 })
  })

  test('all objectives check their final requirement, including personal elimination', () => {
    goals.forEach((goal, i) => {
      const g = rig(game(6, 'mission'), 0)
      g.players[0].mission = missions[i]
      if (goal.color != null) {
        const attacker = goal.color === 0 ? 1 : 0
        g.turn = attacker
        g.players[attacker].mission = missions[i]
        const survivor = g.players.findIndex((p, j) => j !== attacker && p.color !== goal.color)
        g.board.forEach((t) => {
          t.owner = survivor
        })
        pending(g, 0, links[0][0], goal.color)
        apply(g, { type: 'move', n: 3 })
      } else if (goal.ids) {
        const required = [...goal.ids]
        if (goal.extra) required.push(regions.findIndex((_, j) => !required.includes(j)))
        const owned = required.flatMap((j) => regions[j].ids)
        const last = owned.pop()
        owned.forEach((id) => {
          g.board[id].owner = 0
        })
        apply(g, { type: 'deploy', to: owned[0], n: 1 })
        assert.equal(g.winner, null)
        g.board[last].owner = 0
        apply(g, { type: 'deploy', to: last, n: 1 })
      } else {
        rig(g, goal.count - 1)
        g.board.forEach((t) => {
          t.n = goal.min
        })
        apply(g, { type: 'deploy', to: 0, n: 1 })
        assert.equal(g.winner, null)
        g.board[goal.count - 1] = { owner: 0, n: Math.max(1, goal.min - 1) }
        apply(g, { type: 'deploy', to: goal.count - 1, n: 1 })
      }
      assert.equal(g.winner, g.turn)
      assert.equal(g.phase, 'over')
      rejects(g, next)
    })
  })

  test('quick and world wins require completing the final move', () => {
    for (const mode of ['quick', 'world']) {
      const g = rig(game(2, mode), mode === 'quick' ? 24 : 42)
      pending(g, 0, links[0][0], 1)
      apply(g, { type: 'move', n: 4 })
      assert.equal(g.winner, 0)
    }
  })

  test('all bot levels propose legal actions without changing the state', () => {
    for (const mode of ['mission', 'quick', 'world']) {
      const bots = seats(6).map((p) => ({ ...p, bot: ['easy', 'medium', 'hard'][p.color % 3] }))
      const g = start(bots, mode)
      for (let step = 0; step < 1500 && g.phase !== 'over'; step++) {
        const before = JSON.stringify(g)
        const action = botAction(g)
        assert.equal(JSON.stringify(g), before)
        apply(g, action)
        assert.equal(g.board.filter((t) => !t.n).length, Number(g.phase === 'move'))
        assert.equal(g.deck.length + g.discard.length + g.players.flatMap((p) => p.cards).length, 44)
      }
      assert.ok(g.turnNumber > 1 || g.winner !== null)
    }
  })
}
