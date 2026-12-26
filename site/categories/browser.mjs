import assert from 'node:assert/strict'
import { once } from 'node:events'
import { scryptSync, randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { chromium } from 'playwright'

process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
process.env.CATEGORIES_ADMINS = 'CategoryAdmin'
delete process.env.PUBLIC_ORIGIN

const { db } = await import('../records.mjs')
const salt = randomBytes(16).toString('hex')
const hash = scryptSync('test-password-demo-only',salt,64).toString('hex')
db.prepare('INSERT INTO users(name,salt,hash) VALUES(?,?,?)').run('CategoryAdmin',salt,hash)
const { site } = await import('../server.mjs')
const townByLetter = {
  A:'Aberdeen', B:'Bath', C:'Cambridge', D:'Durham', F:'Folkestone', G:'Glasgow',
  L:'London', M:'Manchester', N:'Norwich', O:'Oxford', P:'Perth', R:'Reading',
  S:'Southampton',T:'Torquay',
}
async function visible(locator) { await locator.waitFor({ state:'visible' }) }
async function request(url,action,data = {}, cookie) {
  return fetch(url + '/api/categories',{
    method:'POST', headers:{ 'Content-Type':'application/json','X-Ark':'1', ...(cookie ? { Cookie:cookie } : {}) },
    body:JSON.stringify({ action,...data }),
  })
}

test('desktop and phone browsers can join, reconnect, score, and play solo', { timeout:65000 }, async () => {
  site.listen(0,'127.0.0.1')
  await once(site,'listening')
  const url = 'http://127.0.0.1:' + site.address().port
  const browser = await chromium.launch(process.env.CATEGORIES_CHROMIUM
    ? { executablePath:process.env.CATEGORIES_CHROMIUM } : {})
  const errors = []
  try {
    const desktop = await browser.newContext({ viewport:{ width:1366,height:840 } })
    const mobile = await browser.newContext({ viewport:{ width:390,height:844 }, isMobile:true,hasTouch:true })
    const host = await desktop.newPage()
    const guest = await mobile.newPage()
    for (const page of [host,guest]) page.on('pageerror',error => errors.push(error.message))

    await host.goto(url)
    await host.getByRole('link',{ name:/Play 20 Categories/ }).click()
    await host.getByRole('button',{ name:'Continue as guest' }).click()
    await visible(host.getByRole('heading',{ name:'20 Categories (Town, Country)' }))
    const setup = host.locator('#setup')
    await setup.getByRole('textbox',{name:'Display name'}).fill('Desktop Alice')
    await setup.getByLabel('Choose a portrait').click()
    await setup.getByRole('button',{name:'Portrait 3',exact:true}).click()
    await host.getByRole('button',{name:'Join a room'}).click()
    assert.equal(await host.locator('#join input[name=name]').inputValue(),'Desktop Alice')
    assert.equal(await host.locator('#join summary img').getAttribute('src'),'/avatars/2')
    await host.getByRole('button',{name:'Start a game'}).click()
    await setup.getByLabel('Rounds').fill('1')
    await setup.getByLabel('Round duration').selectOption('60')
    await setup.getByRole('button',{ name:'Create private room' }).click()
    await visible(host.getByRole('heading',{ name:'Game lobby' }))
    const invite = await host.getByLabel('Invitation link').inputValue()
    assert.match(invite,/join=[A-Z2-9]{7}$/)
    await host.getByText('Show invitation QR code').click()
    await visible(host.getByAltText('Invitation QR code'))
    await guest.goto(invite)
    await visible(guest.locator('#join'))
    assert.equal(await guest.locator('#setup').isVisible(),false)
    assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true)
    await guest.locator('#join').getByRole('textbox',{name:'Display name'}).fill('Mobile Bobby')
    await guest.getByRole('button',{name:'Join room'}).click()
    await visible(guest.getByRole('heading',{name:'Game lobby'}))
    await guest.getByRole('button',{name:'Ready up'}).click()
    await host.getByRole('button',{name:'Ready up'}).click()
    await host.getByRole('button',{name:'Start game'}).click()
    await Promise.all([visible(host.getByLabel('Town or city',{exact:true})),visible(guest.getByLabel('Town or city',{exact:true}))])
    const letter = await host.locator('.letter').textContent()
    assert.equal(letter,await guest.locator('.letter').textContent())
    const seconds = text => text.split(':').reduce((total,part) => 60*total + Number(part),0)
    assert.ok(Math.abs(seconds(await host.locator('#countdown').textContent()) -
      seconds(await guest.locator('#countdown').textContent())) <= 2)
    assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true)
    assert.equal(await host.locator('.answer-card').count(),20)
    assert.equal(await guest.locator('.answer-card').count(),20)
    const word = townByLetter[letter]
    assert.ok(word,letter)
    await host.getByLabel('Town or city',{exact:true}).fill(word)
    await visible(host.locator('#status-town').getByText('✓ Valid'))
    await host.getByLabel('Town or city',{exact:true}).press('Enter')
    assert.equal(await host.locator(':focus').getAttribute('id'),'word-county')
    assert.equal(await guest.getByLabel('Town or city',{exact:true}).inputValue(),'')
    assert.equal(await guest.getByText(word,{exact:true}).count(),0)
    await guest.getByLabel('Town or city',{exact:true}).fill(word.toUpperCase())
    await visible(guest.locator('#status-town').getByText('✓ Valid'))
    await mobile.setOffline(true)
    await visible(guest.getByText('Connection lost. Reconnecting…'))
    await mobile.setOffline(false)
    await visible(guest.getByText('Reconnected.'))
    await guest.reload()
    await visible(guest.locator('#status-town').getByText('✓ Valid'))
    assert.equal(await guest.getByLabel('Town or city',{exact:true}).inputValue(),word.toUpperCase())
    await guest.getByRole('button',{name:'Finish my answers'}).click()
    await visible(guest.getByRole('button',{name:'Answers locked'}))
    await host.getByRole('button',{name:'Finish my answers'}).click()
    await Promise.all([visible(host.getByRole('heading',{name:'Joint winners'})),visible(guest.getByRole('heading',{name:'Joint winners'}))])
    await visible(guest.locator('#reveal').getByText(word,{exact:true}))
    assert.equal(await guest.locator('#reveal .result-row').filter({hasText:'Shared answer'}).count(),2)
    assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true)
    await guest.getByRole('button',{name:'Play again'}).click()
    await guest.locator('#setup').getByRole('textbox',{name:'Display name'}).fill('Solo Bobby')
    await guest.getByRole('button',{name:'Solo practice'}).click()
    await visible(guest.getByLabel('Town or city',{exact:true}))
    await guest.getByRole('button',{name:'Finish my answers'}).click()
    await visible(guest.getByText('Waiting for the host').or(guest.getByRole('button',{name:'Next round'})))
    assert.deepEqual(errors,[])
  } finally {
    await browser.close()
    await new Promise(resolve => site.close(resolve))
  }
})

test('the site serves game assets and only allowlisted accounts can administer the bank', { timeout:45000 }, async () => {
  site.listen(0,'127.0.0.1')
  await once(site,'listening')
  const url = 'http://127.0.0.1:' + site.address().port
  try {
    assert.equal((await fetch(url + '/categories/healthz')).status,200)
    assert.equal((await fetch(url + '/categories/bank-data/answers.json.gz')).status,404)
    assert.equal((await request(url,'adminExport')).status,403)
    const account = async (name,action = 'register') => fetch(url + '/api/account',{
      method:'POST', headers:{ 'Content-Type':'application/json','X-Ark':'1' },
      body:JSON.stringify({ action,name,password:'test-password-demo-only' }),
    })
    const guest = await account('NormalPlayer')
    assert.equal(guest.status,200)
    const regular = guest.headers.get('set-cookie').split(';')[0]
    assert.equal((await request(url,'adminSearch',{ query:'Carp' },regular)).status,403)
    const admin = await account('CategoryAdmin','login')
    assert.equal(admin.status,200)
    const cookie = admin.headers.get('set-cookie').split(';')[0]
    assert.equal((await (await request(url,'config',{},cookie)).json()).admin,true)
    const response = await request(url,'adminSearch',{ query:'Carp',category:'aquatic',letter:'C' },cookie)
    assert.equal(response.status,200)
    assert.ok((await response.json()).entries.some(entry => entry.name === 'Carp'))
    const otherOrigin = await fetch(url + '/api/categories',{
      method:'POST', headers:{ 'Content-Type':'application/json','X-Ark':'1',Origin:'https://elsewhere.invalid',Cookie:cookie },
      body:JSON.stringify({ action:'adminOverview' }),
    })
    assert.equal(otherOrigin.status,403)
  } finally { await new Promise(resolve => site.close(resolve)) }
})
