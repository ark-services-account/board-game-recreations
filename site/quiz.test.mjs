import test from 'node:test'
import assert from 'node:assert/strict'
import { quiz } from './quiz.mjs'

test('live quiz protects answers, restricts host controls and scores once per round', () => {
  const q = { prompt: 'Two plus two?', answers: ['4','5'], correct: 0 }
  const host = quiz({action:'create', questions:[q,q]})
  const { code } = host
  const player = quiz({action:'join', code, name:'Alex'})
  assert.throws(() => quiz({action:'join', code, name:'alex'}))
  const state = () => quiz({action:'state', code})
  const advance = (expected,index=0) => quiz({...host, action:'advance', expected,index})
  assert.throws(() => quiz({...player,action:'advance',expected:'lobby',index:0}))
  advance('lobby')
  assert.throws(() => advance('lobby'))
  assert.equal(state().correct, undefined)
  const answer = {...player, action:'answer', index:0, choice:0}
  quiz(answer)
  assert.throws(() => quiz(answer))
  assert.equal(state().players[0].score,0)
  assert.equal(state().choice,undefined)
  advance('question')
  assert.equal(state().correct,0)
  assert.equal(state().players[0].score,1)
  advance('reveal')
  assert.throws(() => quiz(answer))
  advance('question',1)
  advance('reveal',1)
  assert.equal(state().phase,'finished')
  assert.equal(state().players[0].score,1)
  quiz({...host,action:'close'})
  assert.throws(state)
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

test('playing host answers once before reveal and scores alongside guests',()=>{
  const host=quiz({action:'create',name:'Alex',questions:[{picture:'P001',prompt:'Flag?',answers:['UK','USA'],correct:0}]})
  const guest=quiz({action:'join',code:host.code,name:'Sam'})
  assert.throws(()=>quiz({action:'join',code:host.code,name:'alex'}))
  const advance=expected=>quiz({...host,action:'advance',index:0,expected})
  const state=()=>quiz({...host,action:'state'})
  assert.equal(state().picture,undefined)
  advance('lobby')
  assert.equal(state().picture,'P001')
  assert.equal(state().correct,undefined)
  assert.throws(()=>advance('question'))
  quiz({...guest,action:'answer',index:0,choice:1})
  quiz({...host,action:'answer',index:0,choice:0})
  assert.throws(()=>quiz({...host,action:'answer',index:0,choice:1}))
  assert.equal(state().answered,2)
  advance('question')
  advance('reveal')
  assert.deepEqual(state().players,[{name:'Alex',score:1},{name:'Sam',score:0}])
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
