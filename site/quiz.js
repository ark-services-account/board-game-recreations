const params = new URLSearchParams(location.search)
const joinURL = code => location.origin + '/quiz.html?join=' + code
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
function stored(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
function remember(key,value) {
  try { localStorage.setItem(key,value) } catch {}
}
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
  $('actions').insertAdjacentHTML('afterbegin','<button class="primary" id="join">Join with a code</button>')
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
  $('join').onclick=()=>joinForm('')
  $('host').onclick=()=>{
    const name=$('hostName').value.trim()
    remember('quick-quiz-host-name',name)
    enter('host',{action:'create',questions:selectedQuestions(),name:$('participate').checked?(name||'Host'):undefined})
  }
}

function joinForm(code) {
  document.body.className='live'
  panel.innerHTML=`<h2>Join Quick Quiz</h2><form>
    <label for="code">Room code</label><input id="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>
    <label for="nick">Nickname</label><input id="nick" maxlength="24" autocomplete="nickname" required>
    <button class="primary">Join game →</button></form><button class="link" id="tv">Screen mode</button><button class="link" id="back">Back</button>`
  $('code').value=code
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
}

async function enter(role,data) {
  if(busy) return
  busy=true
  try {
    const result=await request(data)
    const room={...result,role}
    try { sessionStorage.setItem('quiz-'+role+room.code,room.token) } catch {}
    history.replaceState(null,'','?'+role+'='+room.code)
    connect(room)
  } catch(e) { $('notice').textContent=e.message }
  finally { busy=false }
}

function leave() {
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
    const state=await request({...room,action:'state'})
    if(room!==session || serial!==generation) return
    const snapshot=JSON.stringify(state)
    if(previous!==snapshot) {
      const old=previous && JSON.parse(previous)
      if(old && old.phase==='question' && state.phase==='question' && old.index===state.index && old.choice===state.choice) {
        if(room.role!=='player') updateCount(state)
      } else draw(state)
      previous=snapshot
    }
    if($('notice').dataset.retry) $('notice').textContent=''
  } catch(e) {
    if(room!==session || serial!==generation) return
    if(e.status===400) {
      leave()
      $('notice').textContent=e.message
      return
    }
    $('notice').textContent=e.message+' Retrying…'
    $('notice').dataset.retry='yes'
  }
  if(session===room && serial===generation) timer=setTimeout(poll,1000)
}
let generation=0

async function act(action,state,choice) {
  if(busy) return
  busy=true
  $('notice').textContent=''
  try {
    await request({...session,action,index:state.index,expected:state.phase,choice})
    if(action==='close') return leave()
  } catch(e) { $('notice').textContent=e.message }
  finally { busy=false }
  if(session) poll()
}

function updateCount(s) {
  const hint=s.name?(s.choice===null?'Pick your answer':'Locked in')+' · ':''
  $('status').textContent=hint+s.answered+' / '+s.players.length+' answered'
}
function draw(s) {
  const {code,role}=session
  const host=role==='host', player=role==='player'
  const lobby=s.phase==='lobby', reveal=s.phase==='reveal', done=s.phase==='finished'
  const showQR=lobby && !player
  const playing=!!s.name
  panel.dataset.phase=s.phase
  if(!previous || JSON.parse(previous).index!==s.index || JSON.parse(previous).phase!==s.phase) scrollTo(0,0)
  panel.innerHTML=`
    <div class="row"><span id="title"></span><span id="info"></span></div>
    <div class="${showQR?'lobby':''}">
    ${showQR?'<div id="qr"></div>':''}
    <div><h2 id="headline"></h2>
    ${showQR?'<div id="url"></div><div class="pin">'+code+'</div>':''}
    <div id="answers"></div><p id="status" role="status"></p>
    <div class="roster" id="roster"></div>
    ${host && !done?'<button class="primary" id="advance"></button>':''}
    </div></div>
    ${host?'<button id="send" class="link">Send to TV</button><a class="link" target="_blank" rel="noopener" href="?screen='+code+'">Open screen mode ↗</a>':''}
    ${!player && document.fullscreenEnabled?'<button class="link" id="full">Full screen</button>':''}
    <button class="link" id="exit">${host?'End room':'Leave'}</button>`
  tvButton()
  $('title').textContent=playing?s.name:'Quick Quiz'
  $('info').textContent=lobby||done?'Room '+code:'Question '+(s.index+1)+' / '+s.total
  if(showQR) {
    $('headline').textContent='Scan to join'
    $('url').textContent=location.host+'/quiz.html'
    const qr=qrcode(0,'M')
    qr.addData(joinURL(code))
    qr.make()
    $('qr').innerHTML=qr.createSvgTag({scalable:true})
  } else if(lobby) $('headline').textContent='You’re in! Waiting for the host…'
  else if(done) $('headline').textContent='Final scores'
  else {
    $('headline').textContent=s.prompt
    showPicture(s.picture)
    if(host && !playing && s.picture) $('title').textContent+=' · '+s.picture
    if(reveal) showCredit(s.picture)
    s.answers.forEach((answer,i)=>{
      const button=document.createElement('button')
      button.style.setProperty('--tint',['#ffc1cb','#bde6ff','#ffe492','#d9caff'][i])
      const badge=document.createElement('b')
      badge.textContent='ABCD'[i]
      const label=document.createElement('span')
      label.textContent=answer
      button.append(badge,label)
      button.disabled=!playing || reveal || s.choice!==null
      if(i===s.choice) button.style.outline='4px solid #653ce7'
      if(i===s.correct) button.className='right'
      else if(reveal && i===s.choice) button.className='wrong'
      button.onclick=()=>act('answer',s,i)
      $('answers').append(button)
    })
  }
  if(lobby) $('status').textContent=s.players.length+' joined'
  else if(reveal) $('status').textContent=(playing?(s.choice===s.correct?'Correct! +1 · ':'Missed it · '):'')+'Answer: '+s.answers[s.correct]
  else if(!done && player) $('status').textContent=s.choice===null?'Pick one answer':'Answer locked in!'
  else if(!done) updateCount(s)
  if(lobby || reveal || done) {
    for(const p of s.players) {
      const chip=document.createElement('span')
      chip.textContent=p.name+(lobby?'':' · '+p.score)
      $('roster').append(chip)
    }
  }
  if($('advance')) {
    $('advance').disabled=!s.players.length || (playing && s.phase==='question' && s.choice===null)
    $('advance').textContent=lobby?'Start quiz':reveal?(s.index+1===s.total?'Final scores':'Next question'):'Reveal answer'
    $('advance').onclick=()=>act('advance',s)
  }
  if($('full')) $('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  if(tvMode) $('exit').hidden=true
  $('exit').onclick=()=>{
    if(!host) leave()
    else if(confirm('Close this room for everyone?')) act('close',s)
  }
}

const role=['host','player','screen'].find(r=>params.has(r))
if(tvMode) standby()
else if(role) {
  const code=params.get(role)
  let token
  try { token=sessionStorage.getItem('quiz-'+role+code) } catch {}
  if(!/^\d{6}$/.test(code)) home()
  else if(role==='screen'||token) connect({code,role,token})
  else joinForm(code)
} else if(params.has('join')) joinForm(params.get('join'))
else home()
