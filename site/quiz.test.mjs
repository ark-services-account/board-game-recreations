import test from 'node:test'
import assert from 'node:assert/strict'
import { quiz } from './quiz.mjs'

test('speed scoring, shared ranks, movement, automatic progression and pause', t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const tick=ms=>t.mock.timers.tick(ms)
  const q={prompt:'Flag?',picture:'P001',answers:['UK','USA'],correct:0}
  const host=quiz({action:'create',questions:[q,q,q],name:'Alex',seconds:30})
  const guest=quiz({action:'join',code:host.code,name:'Sam'})
  const state=()=>quiz({...guest,action:'state'})
  const advance=(expected,index=0)=>quiz({...host,action:'advance',expected,index})
  const answer=(who,index,choice=0)=>quiz({...who,action:'answer',index,choice})
  assert.equal(state().picture,undefined)
  assert.throws(()=>quiz({...guest,action:'advance',expected:'lobby',index:0}))
  assert.throws(()=>quiz({action:'join',code:host.code,name:'alex'}))
  advance('lobby')
  assert.throws(()=>answer(guest,0))
  tick(2000)
  assert.equal(state().picture,'P001')
  assert.throws(()=>advance('question'))
  answer(host,0)
  assert.throws(()=>answer(host,0))
  assert.equal(state().correct,undefined)
  assert.equal(state().players[0].score,0)
  tick(15000)
  answer(guest,0)
  assert.equal(state().phase,'reveal')
  assert.equal(state().correct,0)
  assert.deepEqual(state().players.map(p=>p.score),[1000,750])
  assert.throws(()=>advance('question'))
  tick(8000)
  assert.equal(state().index,1)
  tick(2000)
  assert.throws(()=>answer(guest,0))
  answer(guest,1)
  answer(host,1,1)
  assert.deepEqual(state().players.map(p=>[p.rank,p.name,p.score,p.movement,p.previousOrder]),[[1,'Sam',1750,1,1],[2,'Alex',1000,-1,0]])
  quiz({...host,action:'pause',index:1})
  tick(40000)
  assert.equal(state().phase,'reveal')
  advance('reveal',1)
  tick(32000)
  assert.throws(()=>answer(host,2))
  assert.equal(state().phase,'reveal')
  assert.equal(state().players[0].gained,0)
  tick(8000)
  assert.equal(state().phase,'finished')
  assert.equal(state().players[0].score,1750)
  quiz({...host,action:'close'})
  assert.throws(state)
})

test('equal scores share rank, presenter does not occupy a place',t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const host=quiz({action:'create',questions:[{prompt:'Pick',answers:['A','B'],correct:1}]})
  const players=['A','B','C'].map(name=>quiz({action:'join',code:host.code,name}))
  quiz({...host,action:'advance',expected:'lobby',index:0})
  t.mock.timers.tick(31999)
  players.forEach((p,i)=>quiz({...p,action:'answer',index:0,choice:i===2?0:1}))
  const state=quiz({...host,action:'state'})
  assert.deepEqual(state.players.map(p=>[p.rank,p.score]),[[1,500],[1,500],[3,0]])
  quiz({...host,action:'close'})
})

test('saved seats identify running games privately and recover a locked answer',t=>{
  t.mock.timers.enable({apis:['Date'],now:10000})
  const host=quiz({action:'create',questions:[{prompt:'Pick',answers:['A','B'],correct:1}]})
  const guest=quiz({action:'join',code:host.code,name:'Sam'})
  const other=quiz({action:'join',code:host.code,name:'Alex'})
  const summary=(seat)=>quiz({...seat,action:'resume'})
  assert.throws(()=>summary({code:host.code}),/Session expired/)
  assert.throws(()=>summary({...guest,token:'wrong'}),/Session expired/)
  assert.equal(summary(host).phase,'lobby')
  assert.deepEqual(summary(guest),{phase:'lobby',index:0,total:1,name:'Sam'})
  quiz({...host,action:'advance',expected:'lobby',index:0})
  t.mock.timers.tick(2000)
  quiz({...guest,action:'answer',index:0,choice:1})
  assert.deepEqual(summary(guest),{phase:'question',index:0,total:1,name:'Sam'})
  assert.equal(quiz({...guest,action:'state'}).choice,1)
  assert.equal(quiz({...other,action:'state'}).choice,null)
  quiz({...other,action:'answer',index:0,choice:0})
  t.mock.timers.tick(8000)
  assert.equal(summary(guest).phase,'finished')
  assert.equal(quiz({...guest,action:'state'}).players[0].score,1000)
  t.mock.timers.tick(3*60*60*1000)
  assert.throws(()=>summary(host),/Room unavailable/)
})

test('final pack covers all categories and levels and fits in one room', async () => {
  const {readFile}=await import('node:fs/promises')
  const html=await readFile(new URL('quiz.html',import.meta.url),'utf8')
  const data=id=>JSON.parse(html.split('id="'+id+'">')[1].split('</script>')[0])
  const topics=Object.values(data('christmas'))
  const pictures=data('pictures')
  assert.equal(topics.length,40)
  const questions=topics.flat()
  assert.equal(new Set(questions.map(q=>q.id)).size,960)
  assert.equal(questions.filter(q=>q.picture).length,120)
  assert.equal(Object.keys(pictures).length,60)
  for(const [level,total] of [[1,291],[2,429],[3,240]]){
    const filtered=questions.filter(q=>q.level===level)
    assert.equal(filtered.length,total)
    for(const group of topics) assert.ok(group.filter(q=>q.level===level).length>=6)
    const ids=filtered.map(q=>q.picture).filter(Boolean)
    assert.equal(new Set(ids).size,ids.length)
  }
  for(const q of questions) if(q.picture) assert.ok(pictures[q.picture])
  for(const [id,p] of Object.entries(pictures)){
    assert.ok(p.file.startsWith(id+'.') && p.credit && p.source)
    assert.ok((await readFile(new URL('./pictures/'+p.file,import.meta.url))).length)
  }
  assert.ok(Buffer.byteLength(JSON.stringify({action:'create',questions}))<256*1024)
  assert.throws(()=>quiz({action:'create',questions:[{...questions[0],picture:'https://example.com'}]}))
  const host=quiz({action:'create',questions})
  assert.equal(quiz({...host,action:'state'}).total,960)
  quiz({...host,action:'close'})
})

test('only the host can send a room to an open, paired display', () => {
  const display = 'a'.repeat(36)
  const host = quiz({action:'create',questions:[{prompt:'Colour?',answers:['Red','Blue'],correct:0}]})
  const send = {action:'send', ...host, display}
  assert.throws(()=>quiz(send))
  assert.deepEqual(quiz({action:'display',display}),{})
  assert.throws(()=>quiz({...send,token:'wrong'}))
  quiz(send)
  assert.deepEqual(quiz({action:'display',display}),{code:host.code})
  assert.deepEqual(quiz({action:'display',display}),{})
  quiz({...host,action:'close'})
})

test('Pictures excludes previously selected trivia at every difficulty and length', async () => {
  const {readFile}=await import('node:fs/promises')
  const {runInNewContext}=await import('node:vm')
  const html=await readFile(new URL('quiz.html',import.meta.url),'utf8')
  const script=html.split('<script>')[1].split('</script>')[0]
  const document={getElementById(id){
    return {textContent:html.split('id="'+id+'">')[1]?.split('</script>')[0]}
  }}
  runInNewContext(script+`
    chosen=new Set(topics)
    tab='Pictures'
    for(difficulty of [0,1,2,3]) {
      for(shuffle of [true,false]) {
        for(limit of [0,5,20]) {
          const quiz=selectedQuestions()
          assert.ok(quiz.length && quiz.every(q=>pictures[q.picture]))
        }
      }
    }
    difficulty=limit=0
    tab='Trivia'
    assert.equal(selectedQuestions().length,840)
    tab='All'
    assert.equal(selectedQuestions().length,900)
  `,{document,assert})
})
