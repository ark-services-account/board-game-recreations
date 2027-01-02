import {
  classes,
  paint,
  perks,
  guns,
  arenas,
  story,
  endings,
  mods,
  modes,
  trials,
  medals,
  level,
  fresh,
} from './data.mjs'
import { build, step, swap, reload, special, reward, clamp } from './battle.mjs'
import { render, portrait, drawGun } from './art.mjs'

const $ = (id) => document.getElementById(id),
  ui = $('ui'),
  arena = $('arena'),
  ctx = arena.getContext('2d')
const icons = {
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  story: 'M3 20V4l6-2 7 3 5-2v16l-5 2-7-3-6 2ZM9 2v16m7-13v16',
  trials: 'M9 5a8 8 0 1 0 6 0M12 2v6m0 8v6M2 12h6m8 0h6M12 11v2',
  custom: 'M3 6h8m4 0h6M3 18h12m4 0h2M3 12h2m4 0h12M11 3h4v6h-4zM5 9h4v6H5zM15 15h4v6h-4z',
  kit: 'M3 8 7 3h10l4 5v8l-6 5H9l-6-5ZM3 9l6 2h6l6-2M9 20v-5h6v5',
  medals: 'M5 2h14l-4 8H9ZM9 2l4 8m-1 0a6 6 0 1 0 .1 0ZM12 14v4m-2-2h4',
  settings: 'M3 4h18v15H3zM6 8h1m4 0h1m4 0h1M6 11h1m4 0h1m4 0h1M8 15h8',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  sound: 'M3 9h4l6-5v16l-6-5H3zM16 8q4 4 0 8m3-11q6 7 0 14',
  mute: 'M3 9h4l6-5v16l-6-5H3zM16 9l6 6m0-6-6 6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  check: 'M4 12l5 5L20 6',
  pause: 'M8 5v14m8-14v14',
  coin: 'M12 2l9 5v10l-9 5-9-5V7zM9 8h6m-6 4h6m-6 4h6',
}
const icon = (id) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[id] + '"/></svg>'
const btn = (id, s, style = '', disabled = false) =>
  '<button data-do="' + id + '" class="' + style + '" ' + (disabled ? 'disabled' : '') + '>' + s + '</button>'
const go = (s) => btn('go', s + icon('arrow'), 'primary')
const pad = (n) => String(n).padStart(2, '0')
const action = (id, s) => btn(id, icon(id) + s, 'ghost')
const money = () => '<b class="row"><em>' + icon('coin') + '</em>' + p.cash + ' CR</b>'
const saveKey = 'nightshift-v1'
let db = {
  slot: 0,
  profiles: [fresh(), fresh(), fresh()],
  difficulty: 1,
  music: 32,
  volume: 55,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  muted: false,
  right: 'swap',
}
let canSave = true
try {
  Object.assign(db, JSON.parse(localStorage.getItem(saveKey) || '{}'))
} catch {
  canSave = false
}
let p = db.profiles[db.slot],
  screen = 'home',
  section = 'story',
  origin = 'home',
  index = Math.min(p.done, 14),
  tab = 0
let custom = ['Custom match', 0, 'squad', 10, 2, 3, ''],
  g,
  award,
  won = [],
  resultText = '',
  timer
const input = { x: 770, y: 440, dir: 0, fire: false, down: false },
  keys = new Set()
function save() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(db))
    canSave = true
  } catch {
    canSave = false
    toast('Storage unavailable. Progress is temporary.')
  }
}
function toast(s) {
  $('notice').textContent = s
  clearTimeout(timer)
  timer = setTimeout(() => ($('notice').textContent = ''), 2600)
}
function fit() {
  document.documentElement.style.setProperty('--scale', Math.min(innerWidth / 1280, innerHeight / 720))
}
fit()
addEventListener('resize', fit)
const music = new Audio(new URL('theme.mp3', import.meta.url))
music.loop = true
let audio, noise
function volume() {
  music.volume = db.muted ? 0 : (db.music / 100) * (screen === 'live' ? 0.64 : 0.8)
  if (!music.volume || document.hidden) music.pause()
  else if (audio && music.paused) music.play().catch(() => {})
}
function unlock() {
  if (!audio && window.AudioContext) {
    audio = new AudioContext()
    noise = audio.createBuffer(1, audio.sampleRate * 0.35, audio.sampleRate)
    const arr = noise.getChannelData(0)
    for (let i = 0; i < arr.length; i++) arr[i] = Math.random() * 2 - 1
  }
  if (audio?.state === 'suspended') audio.resume()
  volume()
}
function sound(kind, shape) {
  if (!audio || db.muted || !db.volume) return
  const loud = kind === 'fire',
    shot = loud || kind === 'bot'
  const values = {
    reload: [270, 0.13],
    swap: [570, 0.055],
    jump: [180, 0.11],
    break: [67, 0.31],
    special: [600, 0.42],
    hit: [1290, 0.038],
    kill: [950, 0.15],
    pickup: [740, 0.18],
    menu: [510, 0.06],
    win: [490, 0.6],
    lose: [190, 0.55],
  }
  const [pitch, duration] = shot
    ? [shape === 2 ? 92 : shape === 3 ? 74 : 150, shape === 2 || shape === 3 ? 0.21 : 0.11]
    : values[kind]
  function play(node, strength, filter) {
    const gain = audio.createGain(),
      now = audio.currentTime
    gain.gain.setValueAtTime((strength * db.volume) / 100, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    node.connect(filter || gain)
    if (filter) filter.connect(gain)
    gain.connect(audio.destination)
    node.start()
    node.stop(now + duration)
  }
  if (shot || kind === 'break' || kind === 'reload') {
    const src = audio.createBufferSource(),
      filter = audio.createBiquadFilter()
    src.buffer = noise
    filter.type = 'lowpass'
    filter.frequency.value = pitch * (loud ? 24 : 12)
    play(src, loud ? 0.95 : 0.27, filter)
  }
  const o = audio.createOscillator()
  o.type = shot ? 'sine' : 'triangle'
  o.frequency.value = pitch
  o.frequency.exponentialRampToValueAtTime(
    pitch * (['win', 'pickup', 'special', 'jump', 'kill'].includes(kind) ? 1.9 : 0.32),
    audio.currentTime + duration,
  )
  play(o, loud ? 0.52 : kind === 'bot' ? 0.1 : 0.2)
}
function frame(name, body, foot = '', back = 'Back') {
  return (
    '<header>' +
    btn('back', icon('back') + back, 'ghost') +
    '<h2>' +
    name +
    '</h2>' +
    money() +
    '</header><div class="content">' +
    body +
    '</div><footer>' +
    foot +
    '</footer>'
  )
}
function home() {
  const n = p.stars.length
  return (
    '<div class="embers">' +
    (db.motion
      ? Array.from(
          { length: 38 },
          (_, i) =>
            '<i style="left:' +
            ((i * 197) % 1280) +
            'px;top:' +
            (400 + ((i * 67) % 470)) +
            'px;animation-delay:-' +
            i * 0.47 +
            's"></i>',
        ).join('')
      : '') +
    '</div>' +
    '<header><a href="/" class="ghost">' +
    icon('back') +
    ' Game Room</a>' +
    btn(
      'profiles',
      icon('kit') +
        ' Pilot ' +
        pad(db.slot + 1) +
        '　<span class="muted">' +
        classes[p.role][0] +
        '</span> <em>LV ' +
        level(p.kits[p.role].xp) +
        '</em>',
      'profile',
    ) +
    '</header>' +
    '<div class="homeMenu"><h1>NIGHT<em>SHIFT</em></h1><div class="subtitle">Operation Daybreak</div><nav>' +
    btn('story', icon('story') + 'Campaign' + icon('arrow'), 'primary') +
    btn('trials', icon('trials') + 'Challenges<small>' + n + ' / 15</small>') +
    btn('custom', icon('custom') + 'Custom match') +
    btn('kit', icon('kit') + 'Armoury') +
    btn(
      'medals',
      icon('medals') +
        'Medals<small>' +
        medals.filter((m) => m[2](p)).length +
        ' / ' +
        medals.length +
        '</small>',
    ) +
    '</nav></div><footer><div class="row">' +
    action('settings', 'Controls & settings') +
    btn('mute', icon(db.muted ? 'mute' : 'sound') + (db.muted ? 'Muted' : 'Sound'), 'ghost') +
    '</div>' +
    (!canSave ? '<small>Temporary save</small>' : '') +
    action('full', 'Fullscreen') +
    '</footer>'
  )
}
function current() {
  if (section === 'custom') return custom
  if (section === 'story') return story[index].slice(0, 6)
  return trials[index]
}
const scene = (map, content) =>
  '<div class="map" style="--x:' +
  (map % 2) * 100 +
  '%;--y:' +
  (map % 4 > 1 ? 100 : 0) +
  '%"><div>' +
  content +
  '</div></div>'
function field(label, key, opts, selected) {
  return (
    '<label class="field">' +
    label +
    '<select data-field="' +
    key +
    '">' +
    Object.entries(opts)
      .map(
        ([id, t]) =>
          '<option value="' + id + '" ' + (id == selected ? 'selected' : '') + '>' + t + '</option>',
      )
      .join('') +
    '</select></label>'
  )
}
const difficulty = () => field('Difficulty', 'difficulty', ['Recruit', 'Regular', 'Veteran'], db.difficulty)
function loadout() {
  const k = p.kits[p.role]
  return (
    '<div class="row">' +
    btn('kit', icon('kit') + classes[p.role][0]) +
    '<small>' +
    guns[k.primary][0] +
    '　/　' +
    guns[k.secondary][0] +
    '</small></div><div class="actions">' +
    action('settings', 'Controls') +
    go('Deploy') +
    '</div>'
  )
}
function teams(f, e) {
  return f + (f === 1 ? ' ally' : ' allies') + ' / ' + e + (e === 1 ? ' enemy' : ' enemies')
}
function briefing() {
  const campaign = section === 'story'
  const [title, map, mode, goal, f, e, mod] = current()
  const done = campaign ? p.done : p.stars.length
  const ids = Array.from({ length: 15 }, (_, i) => {
    const locked = campaign && i > p.done,
      passed = campaign ? i < p.done : p.stars.includes(i)
    return btn(
      'select-' + i,
      pad(i + 1) + (locked ? icon('lock') : passed ? icon('check') : ''),
      i === index ? 'on' : '',
      locked,
    )
  }).join('')
  const speaker = story[index][6]
  const narrative = campaign
    ? '<div class="row radio"><div class="face ' +
      speaker +
      '"></div><div><small>' +
      speaker +
      '　//　Radio</small><p>' +
      story[index][7] +
      '</p></div></div>'
    : '<small>Challenge modifier</small><h3>' +
      mods[mod] +
      '</h3><p>Complete the challenge for a first-win credit bonus. Earn medals at five and fifteen clears.</p>'
  return frame(
    campaign ? 'Campaign' : 'Challenges',
    '<div class="split"><div class="panel"><div class="between"><h3>' +
      (campaign ? 'Missions' : 'Trials') +
      '</h3><small>' +
      done +
      ' / 15 clear</small></div><div class="list">' +
      ids +
      '</div>' +
      difficulty() +
      '</div>' +
      '<div class="panel brief">' +
      scene(map, '<small>' + pad(index + 1) + '　/　' + arenas[map] + '</small><h2>' + title + '</h2>') +
      '<div class="details">' +
      narrative +
      '<div class="objective"><b>' +
      modes[mode][0] +
      '　·　' +
      teams(f, e) +
      '</b>' +
      modes[mode][1](goal) +
      '</div></div></div></div>',
    loadout(),
  )
}
function customMenu() {
  const [, map, mode, goal, f, e, mod] = custom
  const names = Object.fromEntries(Object.entries(modes).map(([k, m]) => [k, m[0]]))
  const goals = mode === 'survival' || mode === 'zone' ? [15, 30, 45, 60, 90] : [5, 8, 10, 15, 20, 30]
  return frame(
    'Custom match',
    '<div class="split"><div class="panel">' +
      field('Arena', 1, arenas, map) +
      field('Mode', 2, names, mode) +
      field(
        mode === 'zone' || mode === 'survival'
          ? 'Seconds'
          : mode === 'boss' || mode === 'raid'
            ? 'Enemy limit'
            : 'Score',
        3,
        Object.fromEntries(goals.map((v) => [v, v])),
        goal,
      ) +
      (['solo', 'ladder'].includes(mode) ? '' : field('Allies', 4, [0, 1, 2, 3, 4], f)) +
      field('Enemies', 5, { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6 }, e) +
      difficulty() +
      field(
        'Modifier',
        6,
        {
          '': 'Standard',
          ...Object.fromEntries(
            Object.entries(mods).filter(
              ([k]) => mode !== 'ladder' || !['pistols', 'scope', 'close'].includes(k),
            ),
          ),
        },
        mod,
      ) +
      '</div>' +
      '<div class="panel brief">' +
      scene(map, '<h2>' + arenas[map] + '</h2>') +
      '<div class="details"><h3>' +
      names[mode] +
      '</h3><p>' +
      modes[mode][1](goal) +
      '</p><div class="objective"><b>Rules of engagement</b>' +
      (mods[mod] || 'Standard loadouts and abilities') +
      ' · ' +
      teams(f, e) +
      '</div></div></div></div>',
    loadout(),
  )
}
function armoury() {
  const k = p.kits[p.role],
    c = classes[p.role],
    lv = level(k.xp)
  const selected = tab === 0 ? k.primary : k.secondary
  let body = ''
  if (tab < 2) {
    body =
      '<div class="grid">' +
      guns
        .map(([name, cost], i) => {
          if (tab === 0 ? i >= 9 : i < 9) return ''
          return btn(
            'gun-' + i,
            '<canvas data-gun="' +
              i +
              '" width="217" height="90"></canvas><div class="between">' +
              name +
              '<small>' +
              (i === selected ? 'Equipped' : p.owned.includes(i) ? 'Use' : cost + ' CR') +
              '</small></div>',
            'gun ' + (i === selected ? 'on' : ''),
          )
        })
        .join('') +
      '</div><div class="micro" id="guninfo" style="margin-top:10px"></div>'
  } else if (tab === 2) {
    body =
      perks
        .map(([name, desc, min], i) =>
          btn(
            'perk-' + i,
            name + '<span>' + desc + '</span>' + (min > lv ? 'Lv ' + min : i === k.perk ? icon('check') : ''),
            'perk ' + (k.perk === i ? 'on' : ''),
            min > lv,
          ),
        )
        .join('') + '<p>Earn XP in battle. Each level adds 3 health up to a bonus of 30.</p>'
  } else {
    body =
      '<div class="stack"><h3>Helmet</h3><div class="row">' +
      ['Vanguard', 'Radio', 'Optic']
        .map((s, i) => btn('helmet-' + i, s, i === k.helmet ? 'on' : ''))
        .join('') +
      '</div><h3>Armour paint</h3><div class="row">' +
      paint
        .map(
          (hex, i) =>
            '<button aria-label="Colour ' +
            (i + 1) +
            '" data-do="paint-' +
            i +
            '" style="background:' +
            hex +
            '" class="swatch ' +
            (k.paint === i ? 'on' : '') +
            '"></button>',
        )
        .join('') +
      '</div></div>'
  }
  return frame(
    'Armoury',
    '<div class="tabs">' +
      classes
        .map((c, i) =>
          btn('role-' + i, c[0] + ' <small>Lv ' + level(p.kits[i].xp) + '</small>', i === p.role ? 'on' : ''),
        )
        .join('') +
      '</div>' +
      '<div class="kit"><div class="figure"><canvas id="portrait" width="480" height="360"></canvas><div class="stats"><small class="cyan">Special　/　E</small><h3>' +
      c[1] +
      '</h3><p>' +
      c[2] +
      '</p></div></div><div class="panel gear"><div class="tabs">' +
      ['Primary', 'Sidearm', 'Perks', 'Appearance']
        .map((s, i) => btn('tab-' + i, s, tab === i ? 'on' : ''))
        .join('') +
      '</div>' +
      body +
      '</div></div>',
    '<div class="row"><b>' +
      c[0] +
      '　<em>LV ' +
      lv +
      '</em></b><small>' +
      (k.xp % 250) +
      ' / 250 XP　·　' +
      (c[3] + Math.min(30, (lv - 1) * 3)) +
      ' HP　·　' +
      (c[4] + (k.perk === 2 ? 50 : 0)) +
      ' Armour　·　' +
      perks[k.perk][0] +
      '</small></div>' +
      btn('back', 'Done', 'primary'),
  )
}
function gunInfo(id) {
  const [name, , dmg, rate, clip, sec, , pellets, range] = guns[id]
  $('guninfo').textContent =
    name +
    '　/　' +
    dmg +
    (pellets > 1 ? ' × ' + pellets : '') +
    ' DMG　·　' +
    rate +
    ' RPS　·　' +
    clip +
    ' rounds　·　' +
    sec +
    's reload　·　' +
    range +
    ' range'
}
function records() {
  return frame(
    'Medals',
    '<div class="grid">' +
      medals
        .map(
          ([name, desc, test]) =>
            '<div class="panel record ' +
            (test(p) ? '' : 'locked') +
            '">' +
            icon(test(p) ? 'medals' : 'lock') +
            '<div><h4>' +
            name +
            '</h4><p>' +
            desc +
            '</p></div></div>',
        )
        .join('') +
      '</div>',
    '<b>' +
      p.kills +
      ' eliminations　·　' +
      p.heads +
      ' headshots　·　' +
      p.best +
      ' best streak</b><small>' +
      medals.filter((m) => m[2](p)).length +
      ' / 12 medals</small>',
  )
}
const controlRows = [
  ['A D / ← →', 'Move'],
  ['W / ↑ / Space', 'Jump'],
  ['S / ↓', 'Crouch'],
  ['S + Jump', 'Drop through a platform'],
  ['Mouse / Left click', 'Aim / Fire'],
  ['Q / Shift / Wheel', 'Switch weapon'],
  ['R', 'Reload'],
  ['E / Ctrl', 'Use special'],
  ['Esc / P', 'Pause'],
]
function settings() {
  return frame(
    'Controls & settings',
    '<div class="split" style="grid-template-columns:1fr 1fr"><div class="panel">' +
      controlRows
        .map(
          ([key, act]) =>
            '<div class="field" style="min-height:50px"><kbd>' + key + '</kbd><b>' + act + '</b></div>',
        )
        .join('') +
      '</div><div class="panel">' +
      field(
        'Right click',
        'right',
        { swap: 'Switch weapon', ability: 'Use special', reload: 'Reload', none: 'Disabled' },
        db.right,
      ) +
      ['volume', 'music', 'motion', 'muted']
        .map(
          (key, i) =>
            '<label class="field">' +
            ['Effects', 'Music', 'Screen shake & motion', 'Mute all'][i] +
            '<input data-setting="' +
            key +
            '" ' +
            (i < 2
              ? 'type="range" value="' + db[key] + '"'
              : 'type="checkbox" ' + (db[key] ? 'checked' : '')) +
            '></label>',
        )
        .join('') +
      '<p style="margin-top:20px">Two eliminations in one life charge your special. Crouch for accuracy. Jump over cover and collect green health, blue armour and yellow ammo.</p></div></div>',
    action('full', 'Fullscreen') + btn('back', 'Done', 'primary'),
  )
}
function dialog(title, body, buttons, top = 'Nightshift') {
  return (
    '<div class="dialog"><small class="cyan">' +
    top +
    '</small><h2>' +
    title +
    '</h2>' +
    body +
    '<div class="actions">' +
    buttons +
    '</div></div>'
  )
}
function profiles() {
  return dialog(
    'Choose pilot',
    db.profiles
      .map((q, i) =>
        btn(
          'slot-' + i,
          'Pilot ' +
            pad(i + 1) +
            '<small>' +
            q.done +
            ' / 15 missions　·　' +
            q.kills +
            ' eliminations</small>',
          'slot ' + (i === db.slot ? 'on' : ''),
        ),
      )
      .join('') + '<p>Progress saves automatically in this browser on this device.</p>',
    btn('back', 'Back'),
  )
}
function paused() {
  return dialog(
    'Paused',
    '<p>' +
      modes[g.mode][1](g.goal) +
      '</p><div class="row">' +
      action('settings', 'Controls') +
      action('full', 'Fullscreen') +
      '</div>',
    btn('quit', 'Leave') + btn('restart', 'Retry') + btn('resume', 'Resume', 'primary'),
    g.title,
  )
}
function result() {
  const choice = section === 'story' && index === 14 && g.win
  const next = section !== 'custom' && g.win && index < 14
  return dialog(
    g.win ? 'Victory' : 'Defeat',
    '<p>' +
      resultText +
      '</p>' +
      '<div class="objective"><b>' +
      g.me.kills +
      ' eliminations　·　' +
      g.me.deaths +
      ' deaths　·　' +
      g.best +
      ' best streak</b>+' +
      award.xp +
      ' XP　　+' +
      award.cash +
      ' CR' +
      (award.first ? '　·　First clear' : '') +
      '</div>' +
      (award.rank
        ? '<p><em>' +
          classes[p.role][0] +
          ' promoted to level ' +
          award.rank +
          (award.rank <= 5 ? '　·　' + perks[award.rank - 1][0] + ' unlocked' : '') +
          '</em></p>'
        : '') +
      (won.length ? '<small class="cyan">Medals　' + won.join('　·　') + '</small>' : ''),
    (choice ? '' : btn('quit', 'Briefing')) +
      btn('restart', 'Retry', !next && !choice ? 'primary' : '') +
      (choice
        ? btn('choice', 'Decide', 'primary')
        : next
          ? btn('next', 'Next ' + (section === 'story' ? 'mission' : 'trial'), 'primary')
          : ''),
    g.title,
  )
}
function choice() {
  return dialog(
    'One last order',
    '<div class="row"><div class="face Sol"></div><p>“We can hand the mirrors to the city, or set them loose and wait for sunrise. You got me out, Kite. It’s your call.”</p></div>',
    btn('end-0', 'Return the sun') + btn('end-1', 'Break the array'),
    'Daybreak　/　Final transmission',
  )
}
function ending() {
  return dialog(
    'The end',
    '<p>' +
      resultText +
      '</p><small>15 / 15 missions　·　' +
      (p.ending === 3 ? 'Both endings unlocked' : 'Replay Daybreak for another ending') +
      '</small>',
    btn('home', 'Main menu', 'primary'),
    'Operation Daybreak　/　Complete',
  )
}
function live() {
  const tip =
    section === 'story' && index === 0
      ? 'A / D　Move　　 W　Jump　　 S + W　Drop　　 Mouse　Aim & fire　　 R　Reload　　 Q　Switch　　 E　Special'
      : modes[g.mode][1](g.goal)
  return btn('pause', icon('pause') + ' Esc', 'pause') + '<div class="tip">' + tip + '</div>'
}
function show(name) {
  screen = name
  const overlay = ['paused', 'result', 'choice', 'ending'].includes(name)
  arena.hidden = !overlay && name !== 'live'
  ui.className = overlay ? 'overlay' : name
  document.body.classList.toggle('no-motion', !db.motion)
  ui.innerHTML = {
    home,
    story: briefing,
    trials: briefing,
    custom: customMenu,
    kit: armoury,
    medals: records,
    settings,
    profiles,
    live,
    paused,
    result,
    choice,
    ending,
  }[name]()
  keys.clear()
  input.fire = false
  if (name === 'kit') {
    const k = p.kits[p.role]
    portrait($('portrait'), k, p.role)
    for (const canvas of ui.querySelectorAll('[data-gun]')) {
      const i = Number(canvas.dataset.gun)
      drawGun(canvas, i)
      canvas.parentElement.onpointerenter = () => gunInfo(i)
      canvas.parentElement.onfocus = () => gunInfo(i)
    }
    if (tab < 2) gunInfo(tab ? k.secondary : k.primary)
  }
  if (name === 'live') arena.focus()
  volume()
}
function deploy() {
  g = build(current(), p, db.difficulty, sound)
  input.x = 770
  input.y = 440
  show('live')
  render(ctx, g, input, db.motion)
}
function finish() {
  const before = medals.map((m) => m[2](p))
  const rank = level(p.kits[p.role].xp)
  award = reward(p, g, section, index)
  if (level(p.kits[p.role].xp) > rank) award.rank = level(p.kits[p.role].xp)
  won = medals.filter((m, i) => !before[i] && m[2](p)).map((m) => m[0])
  resultText = g.win
    ? section === 'story'
      ? story[index][8]
      : section === 'trials'
        ? 'Challenge cleared. You’ve completed ' + p.stars.length + ' of 15 trials.'
        : 'Match won. Return to the briefing to set up another battle.'
    : 'Regroup and try again. ' +
      modes[g.mode][1](g.goal) +
      ' Change your class or difficulty in the briefing.'
  save()
  sound(g.win ? 'win' : 'lose')
  show('result')
}
function back() {
  if (screen === 'live') show('paused')
  else if (screen === 'paused') show('live')
  else if (['settings', 'kit'].includes(screen)) show(origin)
  else if (screen === 'result') show(section === 'story' && index === 14 && g.win ? 'choice' : section)
  else if (screen !== 'choice') show('home')
}
ui.addEventListener('click', async (e) => {
  const action = e.target.closest('[data-do]')?.dataset.do
  if (!action) return
  unlock()
  sound('menu')
  const [id, raw] = action.split('-'),
    n = Number(raw)
  const k = p.kits[p.role]
  switch (id) {
    case 'story':
    case 'trials':
    case 'custom':
      section = id
      index =
        id === 'story'
          ? Math.min(p.done, 14)
          : id === 'trials'
            ? Math.max(
                0,
                trials.findIndex((_, i) => !p.stars.includes(i)),
              )
            : 0
      return show(id)
    case 'back':
      return back()
    case 'quit':
      return show(section)
    case 'next':
      index++
      return show(section)
    case 'select':
      index = n
      return show(section)
    case 'slot':
      db.slot = n
      p = db.profiles[n]
      save()
      return show('home')
    case 'kit':
    case 'settings':
      origin = screen
      tab = 0
      return show(id)
    case 'go':
    case 'restart':
      return deploy()
    case 'resume':
      return show('live')
    case 'pause':
      return show('paused')
    case 'end':
      p.ending |= 1 << n
      save()
      resultText = endings[n][1]
      return show('ending')
    case 'role':
      p.role = n
      break
    case 'tab':
      tab = n
      break
    case 'gun':
      if (!p.owned.includes(n)) {
        if (p.cash < guns[n][1]) return toast('Earn ' + (guns[n][1] - p.cash) + ' more credits in battle')
        p.cash -= guns[n][1]
        p.owned.push(n)
        toast(guns[n][0] + ' unlocked for all classes')
      }
      k[tab ? 'secondary' : 'primary'] = n
      break
    case 'perk':
    case 'paint':
    case 'helmet':
      k[id] = n
      break
    case 'mute':
      db.muted = !db.muted
      break
    case 'full':
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch {
        toast('Fullscreen unavailable. Try F11.')
      }
      return
    default:
      return show(id)
  }
  save()
  show(screen)
})
ui.addEventListener('change', (e) => {
  const key = e.target.dataset.field,
    v = e.target.value
  if (!key) return
  if (key === 'difficulty') db.difficulty = Number(v)
  else if (key === 'right') db.right = v
  else {
    custom[key] = [2, 6].includes(+key) ? v : Number(v)
    if (key === '2') {
      custom[3] = ['survival', 'zone'].includes(v) ? 30 : 10
      custom[4] = ['solo', 'ladder'].includes(v) ? 0 : 2
      if (v === 'ladder') custom[6] = ''
    }
    show('custom')
  }
  save()
})
ui.addEventListener('input', (e) => {
  const key = e.target.dataset.setting
  if (!key) return
  db[key] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value)
  volume()
  save()
})
function point(e) {
  const r = arena.getBoundingClientRect()
  input.x = clamp(((e.clientX - r.left) * 1280) / r.width, 0, 1280)
  input.y = clamp(((e.clientY - r.top) * 720) / r.height, 0, 720)
}
arena.onpointermove = point
arena.oncontextmenu = (e) => e.preventDefault()
arena.onpointerdown = (e) => {
  if (screen !== 'live') return
  point(e)
  arena.setPointerCapture(e.pointerId)
  if (e.button === 0) input.fire = true
  if (e.button === 2) ({ swap, reload, ability: special })[db.right]?.(g)
}
addEventListener('pointerup', () => (input.fire = false))
addEventListener('pointercancel', () => (input.fire = false))
let wheel = 0
arena.onwheel = (e) => {
  e.preventDefault()
  if (screen === 'live' && performance.now() - wheel > 260) {
    swap(g)
    wheel = performance.now()
  }
}
const held = (...codes) => codes.some((k) => keys.has(k))
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) {
    back()
    return
  }
  if (e.code === 'KeyP' && screen === 'paused' && !e.repeat) {
    show('live')
    return
  }
  if (screen !== 'live' || e.metaKey || e.altKey) return
  if (e.ctrlKey && !e.code.startsWith('Control') && e.code !== 'KeyW') return
  e.preventDefault()
  if (e.repeat) return
  keys.add(e.code)
  const a = g.me
  if (['KeyW', 'ArrowUp', 'Space'].includes(e.code) && !a.dead) {
    if (held('KeyS', 'ArrowDown') && a.lane && a.lane !== g.lanes[0]) a.drop = true
    else a.jumpBuffer = 0.15
  }
  if (['KeyQ', 'ShiftLeft', 'ShiftRight'].includes(e.code)) swap(g)
  if (['KeyE', 'ControlLeft', 'ControlRight'].includes(e.code)) special(g)
  if (e.code === 'KeyR') reload(g)
  if (e.code === 'KeyP') show('paused')
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  if (screen === 'live') show('paused')
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'live') show('paused')
  volume()
})
let last = 0,
  acc = 0
function loop(now) {
  const dt = Math.min(0.08, (now - last) / 1000)
  last = now
  if (screen === 'live') {
    input.dir = Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft'))
    input.down = held('KeyS', 'ArrowDown')
    acc += dt
    while (acc >= 1 / 120) {
      step(g, input, 1 / 120)
      acc -= 1 / 120
    }
    render(ctx, g, input, db.motion)
    if (g.finished) finish()
  }
  requestAnimationFrame(loop)
}
show('home')
requestAnimationFrame(loop)
