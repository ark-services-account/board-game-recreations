const params = new URLSearchParams(location.search)
const joinURL = code => location.origin + '/quiz.html?join=' + code
const runningGamesMarkup='<div id="runningGames" hidden><h2>Your running games</h2><div></div></div>'
let session, timer, previous, busy = false

async function request(data) {
  const response = await fetch('/api/quiz', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  })
  const result = await response.json()
  if (!response.ok) throw Object.assign(new Error(result.error || 'Room unavailable.'), {status:response.status})
  return result
}

// Only a host with the private pairing link can send a room to this display.
const tvMode=location.pathname==='/tv'
let displayKey
// Count the visit. Results and rooms never depend on this.
if (!tvMode) fetch('/api/account', {
  method:'POST', headers:{'Content-Type':'application/json','X-Ark':'1'}, body:JSON.stringify({action:'sync',page:'quiz',view:true})
}).catch(()=>{})
function stored(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
function remember(key,value) {
  try { localStorage.setItem(key,value) } catch {}
}
const seatKey=({role,code})=>'quiz-'+role+code
const seatStores=['localStorage','sessionStorage']
function savedSeats() {
  const seats=new Map()
  for(const storage of seatStores) {
    try {
      const store=window[storage]
      for(const key of Object.keys(store)) {
        const match=/^quiz-(player|host)(\d{6})$/.exec(key)
        if(match) seats.set(key,{role:match[1],code:match[2],token:store.getItem(key)})
      }
    } catch {}
  }
  return seats
}
function forgetSeat(room) {
  const key=seatKey(room)
  for(const storage of seatStores) {
    try {
      const store=window[storage]
      if(store.getItem(key)===room.token) store.removeItem(key)
    } catch {}
  }
}
function openSeat(room) {
  const key=seatKey(room)
  remember(key,room.token)
  try { sessionStorage.setItem(key,room.token) } catch {}
  history.replaceState(null,'','?'+room.role+'='+room.code)
  connect(room)
}
async function showRunningGames(code='') {
  const list=$('runningGames')
  if(!list) return
  const seats=[...savedSeats().values()].reverse().filter(room=>!code || room.code===code)
  const games=await Promise.all(seats.map(async room=>{
    try { return {room,state:await request({...room,action:'resume'})} }
    catch(e) {
      if(e.status===400) forgetSeat(room)
      return null
    }
  }))
  if(!list.isConnected) return
  const buttons=[]
  for(const game of games) {
    if(!game || game.state.phase==='finished') continue
    const {room,state}=game
    const button=document.createElement('button')
    const progress=state.phase==='lobby'?'In lobby':'Question '+(state.index+1)+' of '+state.total
    const seat=state.name || 'Host'
    button.textContent=(room.role==='host'?'Resume hosting':'Rejoin as '+seat)+' · Room '+room.code+' · '+progress
    button.onclick=()=>openSeat(room)
    buttons.push(button)
  }
  list.querySelector('div').replaceChildren(...buttons)
  list.hidden=!buttons.length
}
function refreshRunningGames() {
  showRunningGames($('code')?.defaultValue || '')
}
function mountRunningGames() {
  panel.insertAdjacentHTML('beforeend',runningGamesMarkup)
  showRunningGames()
}
window.addEventListener('online',refreshRunningGames)
window.addEventListener('pageshow',event=>{
  if(!event.persisted) return
  if(session) poll()
  else refreshRunningGames()
})
let target=stored('quick-quiz-target')
if(/^#pair=[a-f0-9-]{36}$/.test(location.hash)){
  target=location.hash.slice(6)
  remember('quick-quiz-target',target)
  history.replaceState(null,'',location.pathname+location.search)
}
function standby(){
  document.body.className='live screen'
  displayKey=stored('quick-quiz-tv')||Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>n.toString(16).padStart(2,'0')).join('')
  remember('quick-quiz-tv',displayKey)
  panel.innerHTML=`<div class="lobby"><div id="qr"></div><div>
    <h2>Pair your quiz host</h2><p>Scan with the host phone once. Then choose Send to TV in your live room.</p>
    <p>Already paired? Leave this page open.</p>
    <button class="link" id="reset">Reset pairing</button></div></div>`
  const qr=qrcode(0,'M')
  qr.addData(location.origin+'/quiz.html#pair='+displayKey)
  qr.make()
  $('qr').innerHTML=qr.createSvgTag({scalable:true})
  $('reset').onclick=()=>{remember('quick-quiz-tv','');location.reload()}
  waitForHost()
}
async function waitForHost(){
  try {
    const result=await request({action:'display',display:displayKey})
    $('notice').textContent=''
    if(result.code) return connect({role:'screen',code:result.code})
  } catch { $('notice').textContent='Reconnecting to Game Room…' }
  timer=setTimeout(waitForHost,1800)
}
function tvButton(){
  const button=$('send')
  if(!button) return
  button.onclick=async()=>{
    if(!target) return alert('Open '+location.host+'/tv in the TV browser and scan its QR code with your phone. Then host from the paired browser.')
    try {
      await request({...session,action:'send',display:target})
      button.textContent='Sent to TV ✓'
    } catch(e) { $('notice').textContent=e.message }
  }
}

function liveMenu() {
  $('play').textContent='Play solo'
  $('play').insertAdjacentHTML('afterend','<p style="font-size:14px">'+(target?'TV paired · ':'')+'<a href="/tv" target="_blank" rel="noopener">TV setup</a> · Open '+location.host+'/tv on your TV</p>')
  $('play').insertAdjacentHTML('beforebegin',`<label class="switch"><input type="checkbox" id="participate" checked> Play as host</label>
    <input id="hostName" aria-label="Host nickname" placeholder="Your nickname (Host)" maxlength="24" autocomplete="nickname">
    <button class="primary" id="host">Host &amp; play</button>`)
  $('hostName').value=stored('quick-quiz-host-name')||''
  $('participate').onchange=()=>{
    $('hostName').hidden=!$('participate').checked
    $('host').textContent=$('participate').checked?'Host & play':'Host only'
  }
  $('host').onclick=()=>{
    const name=$('hostName').value.trim()
    remember('quick-quiz-host-name',name)
    enter('host',{action:'create',seconds:Number($('seconds').value),questions:selectedQuestions(),name:$('participate').checked?(name||'Host'):undefined})
  }
}

function joinForm(code) {
  document.body.className='live'
  panel.innerHTML=`<h2>Join Quiz Master</h2><form>
    <label for="code">Room code</label><input id="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>
    <label for="nick">Nickname</label><input id="nick" maxlength="24" autocomplete="nickname" required>
    <button class="primary">Join game →</button></form>${runningGamesMarkup}
    <button class="link" id="tv">Screen mode</button><button class="link" id="back">Back</button>`
  $('code').defaultValue=code
  $('back').onclick=leave
  $('tv').onclick=()=>{
    if(/^\d{6}$/.test($('code').value)) location.search='?screen='+$('code').value
    else $('notice').textContent='Enter the six-digit room code.'
  }
  panel.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    enter('player',{action:'join',code:$('code').value,name:$('nick').value})
  }
  $(code?'nick':'code').focus()
  showRunningGames(code)
}

async function enter(role,data) {
  if(busy) return
  busy=true
  try {
    openSeat({...await request(data),role})
  } catch(e) { $('notice').textContent=e.message }
  finally { busy=false }
}

function leave() {
  clearInterval(tick)
  clearTimeout(timer)
  session=null
  if(tvMode) return standby()
  history.replaceState(null,'',location.pathname)
  home()
}

function connect(room) {
  $('notice').textContent=''
  session=room
  scrollTo(0,0)
  previous=''
  document.body.className=room.role==='player'?'live':room.role==='host'?'live screen hosting':'live screen'
  panel.innerHTML='<p>Connecting…</p><button class="link" id="back">Back</button>'
  $('back').onclick=leave
  poll()
}

async function poll() {
  const room=session
  const serial=++generation
  clearTimeout(timer)
  try {
    const sent=Date.now()
    const state=await request({...room,action:'state'})
    if(room!==session || serial!==generation) return
    offset=state.serverTime-(sent+Date.now())/2
    delete state.serverTime
    const snapshot=JSON.stringify(state)
    if(previous!==snapshot) {
      const old=previous && JSON.parse(previous)
      if(old && old.phase==='question' && state.phase==='question' && old.index===state.index && old.choice===state.choice) {
        updateCount(state)
      } else draw(state)
      previous=snapshot
    }
    if($('notice').dataset.retry) $('notice').textContent=''
  } catch(e) {
    if(room!==session || serial!==generation) return
    if(e.status===400) {
      forgetSeat(room)
      leave()
      $('notice').textContent=e.message
      return
    }
    $('notice').textContent=e.message+' Retrying…'
    $('notice').dataset.retry='yes'
  }
  if(session===room && serial===generation) timer=setTimeout(poll,650)
}
let generation=0

async function act(action,state,choice) {
  if(busy) return
  const room=session
  const answers=action==='answer'?$('answers'):null
  if(answers) showChoice(answers,choice)
  busy=true
  $('notice').textContent=''
  try {
    await request({...room,action,index:state.index,expected:state.phase,choice})
    if(action==='close') {
      forgetSeat(room)
      if(room===session) return leave()
    }
  } catch(e) {
    if(answers?.isConnected) showChoice(answers,state.choice)
    if(room===session) $('notice').textContent=e.message
  }
  finally { busy=false }
  if(room===session) poll()
}

let tick, offset=0
function updateCount(s) {
  const hint=s.name?(s.choice===null?'Pick your answer':'Locked in')+' · ':''
  $('status').textContent=hint+s.answered+' / '+s.players.length+' answered'
}

function showChoice(answers,choice) {
  answers.classList.toggle('has-choice',choice!==null)
  Array.from(answers.children).forEach((button,i)=>{
    button.disabled=choice!==null
    button.setAttribute('aria-pressed',i===choice?'true':'false')
  })
}

function celebrate(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const sky=document.createElement('div')
  sky.id='celebrate'
  sky.setAttribute('aria-hidden','true')
  for(let i=0;i<45;i++){
    const piece=document.createElement('i')
    piece.style.left=Math.random()*96+'%'
    piece.style.background=['#ffc627','#6b45ef','#ff527e','#19bf95'][i%4]
    piece.style.animationDelay=Math.random()+'s'
    sky.append(piece)
  }
  panel.append(sky)
  setTimeout(()=>sky.remove(),3600)
}

function animateStandings(list,rows) {
  const duration=1100
  const gap=parseFloat(getComputedStyle(list).rowGap)
  const top=list.getBoundingClientRect().top
  const shifts=rows.map(row=>({...row,box:row.line.getBoundingClientRect()}))
  let previousTop=top+list.clientTop+parseFloat(getComputedStyle(list).paddingTop)
  for(const {player,line,box} of shifts.sort((a,b)=>a.player.previousOrder-b.player.previousOrder)){
    const shift=Math.max(-list.clientHeight,Math.min(list.clientHeight,previousTop-box.top))
    if(shift) line.animate([{transform:'translateY('+shift+'px)'},{transform:'none'}],
      {duration,easing:'cubic-bezier(.2,.75,.25,1)'})
    previousTop+=box.height+gap
  }
  const gains=rows.filter(({player})=>player.gained)
  if(!gains.length) return
  const start=performance.now()
  function count(now){
    if(!list.isConnected) return
    const progress=1-Math.pow(1-Math.min(1,(now-start)/duration),3)
    for(const {player,total} of gains){
      total.textContent=(player.score-Math.round(player.gained*(1-progress))).toLocaleString()
    }
    if(progress<1) requestAnimationFrame(count)
  }
  count(start)
}

function leaderboard(s,animate=false) {
  const heading=document.createElement('h3')
  heading.textContent=s.phase==='finished'?'Final standings':'Leaderboard'
  const list=document.createElement('ol')
  list.className='standings'
  list.tabIndex=0
  list.setAttribute('aria-label',s.phase==='finished'?'Final standings':'Player standings')
  const rows=s.players.map(p=>{
    const line=document.createElement('li')
    line.className='place'+(s.name===p.name?' mine':'')
    if(p.rank===1 && p.score>0) line.classList.add('leading')
    const rank=document.createElement('span')
    rank.className='place-rank'
    rank.textContent='#'+p.rank
    const player=document.createElement('div')
    const name=document.createElement('strong')
    name.textContent=p.name
    player.append(name)
    if(p.movement){
      const delta=document.createElement('span')
      delta.className='place-change'+(p.movement<0?' down':'')
      delta.textContent=p.movement>0?'↑ Up '+p.movement:'↓ Down '+Math.abs(p.movement)
      player.append(delta)
    }
    const score=document.createElement('div')
    score.className='place-score'
    const points=document.createElement('b')
    const total=document.createElement('span')
    total.textContent=p.score.toLocaleString()
    points.append(total,' pts')
    score.append(points)
    if(p.gained){
      const gain=document.createElement('span')
      gain.className='place-gain'
      gain.textContent='+'+p.gained.toLocaleString()+' pts'
      score.append(gain)
    }
    line.append(rank,player,score)
    list.append(line)
    return {player:p,line,total}
  })
  const board=$('board')
  board.append(heading)
  if(s.phase==='finished' && s.players.some(p=>p.gained || p.movement)){
    const caption=document.createElement('p')
    caption.className='standings-caption'
    caption.textContent='Changes in the final round'
    board.append(caption)
  }
  board.append(list)
  if(animate && s.players.every(p=>Number.isInteger(p.previousOrder)) &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches) animateStandings(list,rows)
}

function runClock(s) {
  const question=s.phase==='question'
  const clock=$('clock')
  function update(){
    const now=Date.now()+offset
    const waiting=question && now<s.starts
    $('arena').classList.toggle('waiting',waiting)
    $('answers').inert=waiting
    const left=Math.max(0,s.until-now)
    const seconds=Math.ceil(left/1000)
    if(question){
      clock.textContent=waiting?'Get ready · '+Math.ceil((s.starts-now)/1000):seconds+'s'
      $('bar').style.transform='scaleX('+Math.min(1,left/s.duration)+')'
      if(left<=5000) $('bar').style.background='#df385e'
      if(!left) $('answers').inert=true
      if($('advance')) $('advance').disabled=waiting || !left || (!!s.name && s.choice===null)
    } else {
      const upcoming=s.index+1===s.total?'Final scores':'Next question'
      clock.textContent=s.until?upcoming+' in '+seconds+'s':'Paused by host'
    }
  }
  update()
  if(s.until) tick=setInterval(update,100)
}

function draw(s) {
  clearInterval(tick)
  const {code,role}=session
  const host=role==='host', player=role==='player'
  const lobby=s.phase==='lobby', reveal=s.phase==='reveal', done=s.phase==='finished'
  const showQR=lobby && !player
  const me=s.players.find(p=>p.name===s.name)
  const old=previous && JSON.parse(previous)
  panel.dataset.phase=s.phase
  if(!old || old.index!==s.index || old.phase!==s.phase) scrollTo(0,0)
  panel.innerHTML=`
    <div class="row"><span id="title"></span><span id="info"></span><span id="rank"></span></div>
    <div id="arena" class="${showQR?'lobby':'arena'}">
    ${showQR?'<div id="qr"></div>':''}
    <div>
    ${done?'<img id="podium" src="/master.svg" alt="">':''}
    <div id="clock" class="watch"></div>
    ${s.phase==='question'?'<div id="clockTrack"><div id="bar"></div></div>':''}
    <h2 id="headline"></h2>
    ${showQR?'<div id="url"></div><div class="pin">'+code+'</div>':''}
    ${host && lobby?'<button id="copyInvite" class="link">Copy invite link</button><input id="inviteLink" type="url" aria-label="Invite link" readonly hidden>':''}
    <div id="result" role="status"></div>
    <div id="answers"></div><p id="status" role="status"></p>
    <div class="roster" id="roster"></div>
    ${host && !done && !reveal?'<button class="primary" id="advance"></button>':''}
    </div>
    <div id="board"></div></div>
    ${host && reveal?'<button class="primary" id="advance"></button>'+(s.until?'<button class="link" id="pause">Pause countdown</button>':''):''}
    ${host?'<button id="send" class="link">Send to TV</button><a class="link" target="_blank" rel="noopener" href="?screen='+code+'">Open screen mode ↗</a>':''}
    ${!player && document.fullscreenEnabled?'<button class="link" id="full">Full screen</button>':''}
    ${host?'<button class="link" id="quizMenu">Back to quiz menu</button>':''}
    <button class="link" id="exit">${host?'End room':'Leave'}</button>`
  tvButton()
  $('title').textContent=s.name||'Quiz Master'
  $('info').textContent=lobby||done?'Room '+code:'Question '+(s.index+1)+' / '+s.total
  if(me && !lobby) $('rank').innerHTML='<b>#'+me.rank+'</b> · '+me.score.toLocaleString()+' pts'
  if(showQR) {
    $('headline').textContent='Scan to join'
    $('url').textContent=location.host+'/quiz.html'
    const qr=qrcode(0,'M')
    qr.addData(joinURL(code))
    qr.make()
    $('qr').innerHTML=qr.createSvgTag({scalable:true})
  } else if(lobby) $('headline').textContent='You’re in! Waiting for the host…'
  if(lobby){
    if(host){
      const link=$('inviteLink'), status=$('result')
      link.value=joinURL(code)
      $('copyInvite').onclick=async()=>{
        try {
          await navigator.clipboard.writeText(link.value)
          status.textContent='Invite link copied.'
        } catch {
          link.hidden=false
          link.focus()
          link.select()
          status.textContent='Copy the invite link to share it.'
        }
      }
    }
    $('status').textContent=s.players.length+' joined · '+s.duration/1000+'s per question'
    for(const p of s.players) {
      const chip=document.createElement('span')
      chip.textContent=p.name
      $('roster').append(chip)
    }
  } else if(done){
    const winners=s.players.filter(p=>p.rank===1)
    $('headline').textContent=!s.players[0].score?'Final scores':winners.length===1?winners[0].name+' wins!':'Joint winners!'
    leaderboard(s)
    if(s.players[0].score) celebrate()
  } else if(reveal){
    $('headline').textContent='Leaderboard'
    const feedback=me?(me.gained?'Correct! +'+me.gained+' pts':me.choice===null?'Time’s up':'Incorrect')+' · ':''
    $('result').textContent=feedback+'Answer: '+s.answers[s.correct]
    leaderboard(s,!old || old.phase!=='reveal' || old.index!==s.index)
    if(s.picture) showCredit(s.picture)
    if($('pause')) $('pause').onclick=()=>act('pause',s)
    runClock(s)
  } else {
    $('headline').textContent=s.prompt
    showPicture(s.picture)
    s.answers.forEach((answer,i)=>{
      const button=document.createElement('button')
      button.style.setProperty('--tint',['#ffc1cb','#bde6ff','#ffe492','#d9caff'][i])
      const badge=document.createElement('b')
      badge.textContent='ABCD'[i]
      const label=document.createElement('span')
      label.textContent=answer
      button.append(badge,label)
      button.disabled=!me
      button.onclick=()=>act('answer',s,i)
      $('answers').append(button)
    })
    if(me) showChoice($('answers'),s.choice)
    updateCount(s)
    if(!player) leaderboard(s)
    runClock(s)
  }
  if($('advance')) {
    if(lobby) $('advance').disabled=!s.players.length
    $('advance').textContent=lobby?'Start quiz':reveal?(s.index+1===s.total?'Final scores':'Next question'):'End question early'
    $('advance').onclick=()=>act('advance',s)
  }
  if($('full')) $('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  if(tvMode) $('exit').hidden=true
  if(host) $('quizMenu').onclick=leave
  $('exit').onclick=()=>{
    if(!host) leave()
    else if(confirm('Close this room for everyone?')) act('close',s)
  }
}

const role=['host','player','screen'].find(r=>params.has(r))
if(tvMode) standby()
else if(role) {
  const code=params.get(role)
  if(!/^\d{6}$/.test(code)) home()
  else if(role==='screen') connect({code,role})
  else {
    const seat=savedSeats().get(seatKey({role,code}))
    if(seat) openSeat(seat)
    else joinForm(code)
  }
} else if(params.has('join')) joinForm(params.get('join'))
else home()
