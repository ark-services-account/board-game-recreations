import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createGameService } from './categories/game.mjs'
import { openBank, seedFromFile } from './categories/store.mjs'

const bank = openBank()
seedFromFile(bank)

// Representative factual cases. The checked-in corpus still needs independent human sign-off.
const samples = {
  town: ['Cambridge','Cloud City'], county: ['Cheshire','Cardiff'],
  country: ['Czech Republic','Czechoslovakia'], river: ['River Clyde','Caspian Sea'],
  plant: ['Coriander','cardboard'], flower: ['Crocus','concrete'],
  fruit: ['Cherries','carrot'], vegetable: ['Courgette','cheesecake'],
  bible: ['Cain','Cleopatra'], aquatic: ['Carp','camel'],
  animal: ['Cougar','centaur'], bird: ['Chaffinch','chimpanzee'],
  household: ['Curtain','cricket stadium'], boy: ['Charles','Crzxxdls'],
  girl: ['Charlotte','Chrxxzksv'], occupation: ['Carpenter','cloud'],
  colour: ['Crimson','creamy shade of velvety blue'], sport: ['Cricket','crying'],
  car: ['Citroen','Civic'], instrument: ['Cello','chair'],
}

test('every default category has positive and negative cases and every eligible letter has real examples', () => {
  assert.equal(bank.categories().length,20)
  assert.deepEqual(new Set(bank.categories().map(c => c.id)),new Set(Object.keys(samples)))
  for (const [category,[correct,wrong]] of Object.entries(samples)) {
    assert.equal(bank.validate(category,correct,'C',false).status,'valid',category)
    assert.notEqual(bank.validate(category,wrong,'C',false).status,'valid',category)
  }
  const coverage = bank.coverage()
  assert.equal(coverage.length,26)
  assert.ok(coverage.some(row => !row.eligible))
  assert.ok(coverage.filter(row => row.eligible).length >= 5)
  for (const row of coverage) {
    assert.equal(row.eligible,Object.values(row.byCategory).every(category => category.total > 0))
    if (!row.eligible) continue
    for (const category of bank.categories()) {
      const examples = bank.getExamples(category.id,row.letter,false)
      assert.ok(examples.length,category.id + row.letter)
      for (const example of examples) assert.equal(bank.validate(category.id,example,row.letter,false).status,'valid')
    }
  }
})

test('normalisation, geography policies, aliases and typo suggestions', () => {
  const validate = (category,text,letter,worldwide = false) => bank.validate(category,text,letter,worldwide)
  const id = (...params) => validate(...params).id
  assert.equal(id('vegetable',' CHILLI ','C'),id('vegetable','chili','C'))
  assert.equal(id('colour','grey','G'),id('colour','GRAY','G'))
  assert.equal(id('car','PORSCHE','P'),id('car','Porsche','P'))
  assert.equal(id('car','Citroën','C'),id('car','citroen','C'))
  assert.equal(id('river',' River   Thames ','T'),id('river','Thames','T'))
  assert.equal(id('plant','Cilantro','C'),id('plant','Coriander','C'))
  assert.equal(id('vegetable','Courgette','C'),id('vegetable','zucchini','Z'))
  assert.equal(id('animal','Mountain lion','M'),id('animal','Puma','P'))
  assert.equal(id('animal','puma','P'),id('animal','Cougar','C'))
  assert.equal(id('country','Czechia','C'),id('country','Czech Republic','C'))
  assert.equal(id('bible','Saint Paul','S'),id('bible','St. Paul','S'))
  for (const [cat,text,letter] of [['river','River Thames','R'],['vegetable','zucchini','C'],
    ['animal','Puma','C'],['county','Yorkshire','Y'],['country','Greenland','G'],['country','GB','G']]) {
    assert.notEqual(validate(cat,text,letter).status,'valid',text)
  }
  assert.equal(validate('county','County Durham','C').status,'valid')
  assert.equal(validate('county','Wales','W').status,'unverified')
  assert.equal(validate('country','England','E').status,'valid')
  assert.equal(validate('country','Northern Ireland','N').status,'valid')
  assert.equal(validate('town','Paris','P',true).status,'valid')
  assert.notEqual(validate('town','Paris','P').status,'valid')
  assert.notEqual(validate('town','Camden Town','C').status,'valid')
  assert.equal(validate('car','Porshce','P').status,'typo')
  assert.equal(validate('car','Porshce','P').suggestion,'Porsche')
})

function fixture({ letters = ['C'], stored = bank } = {}) {
  let now = Date.now()
  let pickIndex = 0
  const timers = new Set()
  const records = []
  const coverage = stored.coverage().filter(row => letters.includes(row.letter))
    .map(row => ({ ...row,difficulty:letters.indexOf(row.letter)/10 }))
  const data = { ...stored,coverage: () => coverage }
  const game = createGameService(data,{
    clock: () => now, pick: max => Math.floor(pickIndex++ / 7) % max,
    schedule: (fn, delay) => { const handle = { fn, at:now+delay }; timers.add(handle); return handle },
    cancel: handle => timers.delete(handle),
    record: (...args) => records.push(args),
  })
  const advance = (ms, runTimers = true) => {
    now += ms
    if (runTimers) for (const item of [...timers]) if (item.at <= now) { timers.delete(item); item.fn() }
  }
  const action = (seat, action, payload = {}, account = null) => game.act({
    code:seat.code,token:seat.token,round:seat.round || 1,...payload,action,
  },account)
  return { game,advance,action,records }
}

test('seats, private timing and validation, canonical duplicate scoring and reconnection', () => {
  const { game,advance,action } = fixture()
  const host = { name:'HostAccount',avatar:{ id:'123',revision:1 } }
  const a = game.act({ action:'create',name:'Alice',rounds:1,duration:60 },host)
  const b = game.act({ action:'join',name:'Bobby',code:a.code })
  assert.throws(() => action(a,'state'),{ status:403 })
  assert.throws(() => action(b,'start'),{ status:403 })
  assert.throws(() => action(a,'start',{},host),{ status:409 })
  action(a,'ready',{ ready:true },host)
  action(b,'ready',{ ready:true })
  const start = action(a,'start',{},host)
  assert.equal(start.letter,undefined)
  assert.equal(start.deadline - start.starts,60000)
  assert.throws(() => action(b,'answer',{ category:'country',text:'Canada' }),{ status:409 })
  advance(2500)
  const answer = (seat,category,text) => action(seat,'answer',{ category,text },seat === a ? host : null)
  answer(a,'country','Czechia')
  answer(b,'country','Czech Republic')
  answer(a,'aquatic','Common carp')
  const repeated = answer(a,'animal','Carp')
  assert.match(repeated.answers.animal.reason,/Already used/)
  answer(b,'aquatic','Catfish')
  answer(b,'household','Crispophone')
  const sameRoom = action(b,'state')
  assert.equal(sameRoom.letter,'C')
  assert.equal(sameRoom.deadline,start.deadline)
  assert.equal(sameRoom.answers.country.text,'Czech Republic')
  assert.doesNotMatch(JSON.stringify(sameRoom),/Czechia|Common carp|curated:/)
  assert.throws(() => action(b,'results'),{ status:409 })
  assert.throws(() => action(b,'hint',{ category:'country',request:'sample-request-000' }),{ status:409 })
  advance(14000)
  assert.equal(action(b,'state').players.find(p => p.id === a.id).connected,false)
  assert.equal(game.act({ action:'join',code:a.code },host).answers.country.text,'Czechia')
  action(b,'finish')
  assert.throws(() => answer(b,'country','Canada'),{ status:409 })
  advance(46000,false)
  assert.throws(() => answer(a,'country','Canada'),{ status:409 })
  const results = action(b,'results')
  assert.equal(results.scores[a.id].score,15)
  assert.equal(results.scores[b.id].score,15)
  assert.equal(results.scores[a.id].duplicate,1)
  assert.equal(results.scores[a.id].rejected,1)
  assert.equal(results.breakdown.find(row => row.category.id === 'country').results[0].status,'duplicate')
  assert.ok(results.breakdown.find(row => row.category.id === 'instrument').examples.length)
  assert.equal(action(b,'state').standings.filter(p => p.rank === 1).length,2)
  action(b,'report',{ category:'household' })
  action(b,'report',{ category:'household' })
  assert.equal(bank.manage('adminOverview',{},'test').rejections.find(r => r.sample === 'Crispophone').reports,1)
})

test('hints are private, factual, idempotent and reset each round; finish and simultaneous rooms', () => {
  const { game,advance,action } = fixture({ letters:['C','S'] })
  const a = game.act({ action:'create',name:'Solo Alice',solo:true,rounds:3,duration:60 })
  const b = game.act({ action:'create',name:'Solo Bobby',solo:true,rounds:1,duration:90 })
  assert.notEqual(a.code,b.code)
  assert.throws(() => game.act({action:'state',code:b.code,token:a.token}),{status:403})
  advance(2500)
  const letter = action(a,'state').letter
  assert.equal(letter,'C')
  const hint = (category,request) => action(a,'hint',{ category,request })
  assert.throws(() => hint('invalid','sample-request-000'),{status:400})
  const first = hint('county','sample-request-001')
  assert.equal(first.hintsLeft,1)
  assert.match(first.hints[0].clue,/Chester|county|Welsh/i)
  assert.doesNotMatch(first.hints[0].clue,/Cheshire/i)
  assert.equal(hint('county','sample-request-001').hintsLeft,1)
  assert.equal(hint('aquatic','sample-request-002').hintsLeft,0)
  assert.throws(() => hint('bible','sample-request-003'),{status:409})
  assert.equal(action(b,'state').hintsLeft,2)
  action(a,'finish')
  assert.equal(action(a,'results').scores[a.id].hints,2)
  action(a,'next')
  advance(2500)
  const second = action(a,'state')
  assert.notEqual(second.letter,letter)
  assert.equal(second.hintsLeft,2)
  action(a,'finish',{round:second.round})
  action(a,'next',{round:second.round})
  advance(2500)
  assert.ok([letter,second.letter].includes(action(a,'state').letter))
  assert.equal(action(b,'state').phase,'round')
  advance(100000)
  assert.equal(action(b,'state').phase,'finished')
})

test('classic mode ends the shared round when the first complete sheet is valid', () => {
  const { game,advance,action } = fixture()
  const host = game.act({ action:'create',name:'Alice',classic:true,rounds:1,duration:60 })
  const guest = game.act({ action:'join',name:'Bobby',code:host.code })
  action(host,'ready',{ready:true})
  action(guest,'ready',{ready:true})
  action(host,'start')
  advance(2500)
  for (const [category,[text]] of Object.entries(samples)) {
    const state = action(host,'answer',{category,text})
    assert.equal(state.phase,category === 'instrument' ? 'finished' : 'round')
  }
  assert.throws(() => action(guest,'answer',{category:'country',text:'Canada'}),{status:409})
  assert.equal(action(guest,'results').scores[host.id].score,200)
})

test('admin import is transactional, verified-only, reversible with disable and persists across open', () => {
  const folder = mkdtempSync(join(tmpdir(),'tc-test-'))
  const file = join(folder,'bank.sqlite')
  let stored = openBank(file)
  try {
    stored.seed([['test:word','Carrot',['vegetable'],'Test source',1]])
    assert.equal(stored.coverage().find(r => r.letter === 'C').byCategory.vegetable.total,1)
    const entry = { id:'new:clair',name:'Clarinette',categories:['instrument'],source:'Test source',verified:true }
    assert.throws(() => stored.manage('adminImport',{entries:[entry,{...entry,id:'bad',categories:['nonexistent']}]},'admin'))
    assert.equal(stored.getAnswer(entry.id),undefined)
    stored.manage('adminSave',{ entry:{...entry,verified:false} },'admin')
    assert.equal(stored.validate('instrument','Clarinette','C',false).status,'unverified')
    assert.throws(() => stored.manage('adminSave',{entry:{...entry,hints:[{level:'easy',clue:'The Clarinette'}]}},'admin'),/contains the answer/)
    stored.manage('adminSave',{ entry },'admin')
    stored.manage('adminSave',{ entry:{...entry,id:'new:clarinet',name:'Clarinet'} },'admin')
    stored.manage('adminMerge',{ keep:'new:clarinet',remove:entry.id },'admin')
    assert.equal(stored.validate('instrument','Clarinette','C',false).id,'new:clarinet')
    stored.manage('adminDisable',{ id:'new:clarinet' },'admin')
    assert.equal(stored.validate('instrument','Clarinette','C',false).status,'unverified')
    stored.db.close()
    stored = openBank(file)
    stored.seed([['test:word','Cabbage',['vegetable'],'Updated source',1]])
    assert.equal(stored.getAnswer('test:word').name,'Carrot')
    assert.equal(stored.manage('adminOverview',{},'admin').audit.length,5)
  } finally { stored?.db.close(); rmSync(folder,{recursive:true,force:true}) }
})

test('guess budget limits automated discovery and leaves players able to edit saved answers', () => {
  const { game,advance,action } = fixture()
  const a = game.act({ action:'create',name:'Alice',solo:true,duration:60 })
  advance(2500)
  for (let i=0;i<24;i++) action(a,'answer',{ category:'instrument',text:'C guess ' + i })
  assert.throws(() => action(a,'answer',{ category:'instrument',text:'Clarinet' }),{status:429})
  assert.equal(action(a,'answer',{ category:'instrument',text:'C guess 0' }).answers.instrument.text,'C guess 0')
  assert.equal(action(a,'answer',{ category:'instrument',text:'' }).answers.instrument,undefined)
})


test('bulk seed update previews changes and preserves administrator overrides and removed upstream IDs', () => {
  const stored = openBank()
  const first = ['source:1','Carrot',['vegetable'],'Test source',1]
  const second = ['source:2','Cardoon',['vegetable'],'Test source',1]
  const third = ['source:3','Cabbage',['vegetable'],'Test source',1]
  stored.seed([first,second,third])
  stored.manage('adminDisable',{ id:'source:1' },'admin')
  const update = [
    ['source:1','Carrots',['vegetable'],'New source',1],
    ['source:2','Cardoon',['vegetable'],'New source',1],
    ['source:4','Celeriac',['vegetable'],'New source',1],
  ]
  const preview = stored.updateSeed(update)
  assert.equal(preview.updated,1)
  assert.equal(preview.added,1)
  assert.deepEqual(preview.preservedIds,['source:1'])
  assert.deepEqual(preview.removedUpstreamIds,['source:3'])
  assert.equal(stored.getAnswer('source:2').source,'Test source')
  stored.updateSeed(update,true)
  assert.equal(stored.getAnswer('source:1').enabled,0)
  assert.equal(stored.getAnswer('source:2').source,'New source')
  assert.ok(stored.getAnswer('source:3'))
  assert.ok(stored.getAnswer('source:4'))
  assert.equal(stored.updateSeed(update).updated,0)
  stored.db.close()
})
