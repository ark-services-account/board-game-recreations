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

test('Family Christmas Trivia fits in one live room and preserves all 35 rounds', async () => {
  const { readFile } = await import('node:fs/promises')
  const html = await readFile(new URL('quiz.html', import.meta.url), 'utf8')
  const sets = JSON.parse(html.split('id="christmas">')[1].split('</script>')[0])
  assert.equal(sets.length, 35)
  const questions = sets.flatMap(([, lines]) => {
    assert.equal(lines.length, 12)
    return lines.map(line => {
      const [prompt, ...choices] = line.split(' | ')
      assert.equal(choices.length, 4)
      assert.equal(choices.filter(c => c.startsWith('*')).length, 1)
      return { prompt, answers: choices.map(c => c.replace(/^\*/, '')), correct: choices.findIndex(c => c.startsWith('*')) }
    })
  })
  assert.ok(Buffer.byteLength(JSON.stringify({action:'create', questions})) < 128 * 1024)
  const host = quiz({action:'create', questions})
  assert.equal(quiz({...host, action:'state'}).total, 420)
  quiz({...host, action:'close'})
})

test('picture rounds use local assets and only send an approved clue during play', async () => {
  const { readFile } = await import('node:fs/promises')
  const html = await readFile(new URL('quiz.html', import.meta.url), 'utf8')
  const pictures = JSON.parse(html.split('id="pictures">')[1].split('</script>')[0])
  const questions = Object.entries(pictures).map(([picture,{prompt,answers,correct}])=>({picture,prompt,answers,correct}))
  assert.equal(questions.length,60)
  for (const [id,p] of Object.entries(pictures)) {
    assert.ok(p.file.startsWith(id+'.') && p.credit && p.source)
    assert.ok((await readFile(new URL('./pictures/'+p.file, import.meta.url))).length)
  }
  assert.throws(()=>quiz({action:'create',questions:[{...questions[0],picture:'https://example.com'}]}))
  const host=quiz({action:'create',questions})
  const player=quiz({action:'join',code:host.code,name:'Sam'})
  assert.equal(quiz({...player,action:'state'}).picture,undefined)
  quiz({...host,action:'advance',expected:'lobby',index:0})
  const state=quiz({...player,action:'state'})
  assert.equal(state.picture,'P001')
  assert.equal(state.correct,undefined)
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
