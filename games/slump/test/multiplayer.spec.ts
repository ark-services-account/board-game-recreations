import { test, expect, devices } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { COMPANIES, displayCode, normaliseCode } from '../src/shared.ts';
import type { Snapshot } from '../src/shared.ts';

const { defaultBrowserType: _mobileBrowser, ...touchPhone } = devices['iPhone 13'];

async function create(page: Page, base: string) {
  await page.goto(base);
  await expect(page).toHaveTitle('Flutter');
  await page.getByLabel('Display name').fill('Ada');
  await page.getByRole('button', { name: 'Open lobby' }).click();
  await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
  const code = (await page.getByTestId('room-code').textContent())!;
  expect(code).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  return normaliseCode(code);
}

async function joinRoom(page: Page, base: string, code: string, name: string, invite = false) {
  await page.goto(invite ? base + '/?room=' + displayCode(code) : base);
  if (!invite) {
    await page.getByLabel('Room code').fill(code.slice(0, 3).toLowerCase() + '   ' + code.slice(3).toLowerCase());
  } else await expect(page.getByLabel('Room code')).toHaveValue(displayCode(code));
  await page.getByLabel('Display name').fill(name);
  await page.getByRole('button', { name: 'Join room' }).click();
  await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
}

const state = async (context: BrowserContext, base: string, code: string) => {
  const result = await context.request.get(base + '/api/rooms/' + code + '/state');
  expect(result.ok()).toBeTruthy();
  return await result.json() as Snapshot;
};

const dismiss = async (page: Page) => {
  const modal = page.locator('#dialog');
  if (await modal.isVisible()) await modal.getByRole('button', { name: 'Close' }).click();
  await expect(modal).toBeHidden();
};

async function match(pages: Page[], contexts: BrowserContext[], base: string, code: string, phase: Snapshot['phase']) {
  const all = await Promise.all(contexts.map(context => state(context, base, code)));
  expect(new Set(all.map(room => room.you)).size).toBe(all.length);
  expect(all[0].phase).toBe(phase);
  const publicData = (room: Snapshot) => ({
    turn: room.turn?.player, stocks: room.stocks, players: room.players.map(({ id, cash, lots, wealth }) => ({ id, cash, lots, wealth })),
    phase: room.phase, result: room.result,
  });
  for (let index = 0; index < pages.length; index++) {
    expect(publicData(all[index])).toEqual(publicData(all[0]));
    if (phase === 'lobby') continue;
    const me = all[index].players.find(player => player.id === all[index].you)!;
    const page = pages[index];
    await expect(page.locator('#main').getByTestId('cash')).toHaveText('£' + me.cash.toLocaleString('en-GB'));
    await expect(page.locator('#main').getByTestId('wealth')).toHaveText('£' + me.wealth.toLocaleString('en-GB'));
    if (phase === 'playing') {
      await expect(page.getByTestId('turn-status')).toHaveText(
        all[index].turn?.player === me.id ? 'Your turn' : all[index].players.find(p => p.id === all[index].turn?.player)!.name + '’s turn');
      await expect(page.locator('.seat[aria-current="true"]')).toHaveAttribute('data-value', all[0].turn!.player);
    }
    const names = (await page.locator('meta[name="flutter-companies"]').getAttribute('content'))!.split('|');
    await expect(page.locator('.quotes .remaining')).toHaveText(all[index].stocks.map(stock => stock.supply + ' left'));
    for (const [slot, stock] of all[index].stocks.entries()) {
      await expect(page.getByRole('button', { name: names[slot] + ', £' + stock.price + ', ' + stock.supply + ' of ' + stock.total + ' certificates available', exact: true })).toHaveCount(1);
    }
  }
  return all;
}

/** Opens a company's certificate fan (if needed) and buys one certificate with a single tap. */
async function buyOne(page: Page, company: RegExp) {
  const dialog = page.locator('#dialog');
  await openCompany(page, company);
  await expect(dialog.locator('.cert').first()).toBeVisible();
  const mine = await dialog.locator('.cert.mine').count();
  await dialog.getByRole('button', { name: /^Buy certificate/ }).first().click();
  await expect(dialog.locator('.cert.mine')).toHaveCount(mine + 1);
}

/** Opens a company's certificates with the keyboard, retrying if a live update redraws the screen mid-press. */
async function openCompany(page: Page, company: RegExp) {
  await expect(async () => {
    if (!await page.locator('#dialog').isVisible()) await page.getByRole('button', { name: company }).press('Enter');
    await expect(page.locator('#dialog').locator('.cert').first()).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15_000 });
}

async function setSwitch(page: Page, label: string, on: boolean) {
  await page.getByRole('button', { name: 'Settings' }).click();
  const toggle = page.locator('#dialog').getByRole('switch', { name: label });
  if (await toggle.getAttribute('aria-checked') !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', String(on));
  await dismiss(page);
}

async function freePort() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const address = socket.address();
  if (!address || typeof address === 'string') throw new Error('No local test port');
  const port = address.port;
  await new Promise<void>(resolve => socket.close(() => resolve()));
  return port;
}

test('three browsers trade with certificates, restart mid-turn, close two rounds and rematch', async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  test.skip(Boolean(process.env.MARKET_LIVE_URL), 'Local restart test');
  const directory = mkdtempSync(join(tmpdir(), 'slump-browser-'));
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  let server: ChildProcess | undefined;
  const contexts: BrowserContext[] = [];
  const start = async () => {
    server = spawn(process.execPath, ['src/server.ts'], {
      env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DATABASE_PATH: join(directory, 'test.sqlite') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const processOutput: string[] = [];
    server.stderr?.on('data', data => processOutput.push(String(data)));
    try {
      await expect.poll(async () => {
        try { return (await fetch(base + '/healthz')).status; } catch { return 0; }
      }, { timeout: 8000 }).toBe(200);
    } catch (error) {
      throw new Error(processOutput.join(''), { cause: error });
    }
  };
  const stop = async () => {
    if (!server || server.exitCode !== null || server.signalCode) return;
    const closed = once(server, 'exit');
    server.kill();
    await closed;
  };
  const shot = async (page: Page, name: string) => {
    await page.screenshot({ path: testInfo.outputPath(name + '.png') });
    await testInfo.attach(name, { path: testInfo.outputPath(name + '.png'), contentType: 'image/png' });
  };
  try {
    await start();
    contexts.push(
      await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }),
      await browser.newContext({ viewport: { width: 1100, height: 820 }, reducedMotion: 'reduce' }),
      await browser.newContext(touchPhone),
    );
    await contexts[1].addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        if (type.startsWith('webgl')) return null;
        return Reflect.apply(original, this, [type, ...args]);
      } as typeof original;
    });
    const pages = await Promise.all(contexts.map(ctx => ctx.newPage()));
    const exceptions: string[] = [];
    for (const page of pages) page.on('pageerror', error => exceptions.push(error.message));
    const [host, second, phone] = pages;

    const code = await create(host, base);
    await host.getByRole('button', { name: 'Copy code' }).click();
    expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(displayCode(code));
    await host.getByRole('button', { name: 'Copy invite link' }).click();
    const invite = await host.evaluate(() => navigator.clipboard.readText());
    expect(invite).toBe(base + '/?room=' + displayCode(code));

    // Public game: Ben finds it on the home page and joins from the list.
    await host.getByRole('switch').click();
    await expect(host.getByText('Listed on the home page so anyone can join.')).toBeVisible();
    await second.goto(base);
    await expect(second.locator('.public-games')).toContainText('Ada’s game', { timeout: 15_000 });
    await second.locator('.public-games').getByRole('button', { name: 'Join' }).click();
    await expect(second.getByLabel('Room code')).toHaveValue(code);
    await second.getByLabel('Display name').fill('Ben');
    await second.getByRole('button', { name: 'Join room' }).click();
    await expect(second.getByRole('heading', { name: 'Lobby' })).toBeVisible();
    await joinRoom(phone, new URL(invite).origin, code, 'Cleo', true);

    // Bots can be added and removed by the host.
    await host.getByRole('button', { name: '+ Hard' }).click();
    await expect(host.getByText('4 / 8')).toBeVisible();
    await expect(phone.getByText(/Margot \(Hard bot\)/)).toBeVisible();
    await shot(host, 'lobby');
    await host.getByRole('button', { name: /Remove Margot/ }).click();
    await expect(host.getByText('3 / 8')).toBeVisible();
    await expect(host.getByLabel('Turn time')).toHaveValue('0');
    await expect(phone.getByRole('button', { name: 'Start match' })).toHaveCount(0);
    await host.getByLabel('Starting cash (£)').fill('600');
    await host.getByLabel('Target wealth (£)').fill('10000');
    await host.getByLabel('Maximum rounds').fill('2');
    await host.getByRole('button', { name: 'Save settings' }).click();
    await expect(second.getByLabel('Starting cash (£)')).toHaveValue('600');
    await host.getByRole('button', { name: 'Start match' }).click();
    for (const page of pages) await expect(page.getByTestId('turn-status')).toBeVisible();

    const [first, , mobile] = await match(pages, contexts, base, code, 'playing');
    expect(first.stocks.every(stock => stock.total === 4 && stock.supply === 4 && stock.price === 100)).toBe(true);
    expect(first.turn?.deadline).toBeNull();
    await expect(host.locator('#board-slot canvas')).toHaveCount(1);
    await expect(phone.locator('#board-slot canvas')).toHaveCount(1);
    await expect(second.getByTestId('trading-board')).toBeVisible();
    await expect(second.locator('#board-slot canvas')).toHaveCount(0);
    await expect(second.locator('.price-peg[data-peg]')).toHaveCount(6);
    await expect(second.locator('.traveller-peg.stacked')).toHaveCount(6);
    await expect(second.locator('.cell.slump')).toHaveCount(12);
    await expect(second.locator('.cell.news .c-mark')).toHaveCount(18);
    await expect(second.locator('.flat-board .labels')).toHaveCount(2);
    await expect(second.locator('.board-title')).toHaveText('FLUTTER');
    await expect(second.locator('.flat-board circle')).toHaveCount(180);
    await expect(second.locator('.flat-board .labels').first()).toContainText('CONTINGENCIES');
    await expect(second.locator('.flat-board .labels').last()).toContainText('BANKRUPT');
    for (const page of pages) {
      await expect(page.locator('.quotes .remaining').first()).toBeInViewport();
      await expect(page.locator('.quotes .remaining').last()).toBeInViewport();
      const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]);
      expect(size[0]).toBeLessThanOrEqual(size[2]);
      expect(size[1]).toBeLessThanOrEqual(size[3]);
    }
    const ids = (await Promise.all(contexts.map(ctx => state(ctx, base, code)))).map(room => room.you);
    const opener = ids.indexOf(first.turn!.player);
    const actor = pages[opener];
    await expect(actor.locator('.banner')).toHaveCount(0);
    for (const page of pages) await expect(page.locator('.seat.current .turn-tag')).toHaveText('Turn');
    await host.waitForTimeout(1500);
    await shot(host, 'desktop-board');
    await shot(second, 'flat-board');
    await phone.waitForTimeout(1500);
    await shot(phone, 'phone-board');

    // Leaving asks first.
    await phone.getByRole('button', { name: 'Leave game' }).tap();
    await expect(phone.getByRole('heading', { name: 'Are you sure you want to leave?' })).toBeVisible();
    await phone.getByRole('button', { name: 'Stay' }).tap();
    await expect(phone.locator('#dialog')).toBeHidden();

    await openCompany(phone, /Bluewater Shipping,.*4 of 4/);
    await expect(phone.getByRole('heading', { name: 'Bluewater Shipping' })).toBeVisible();
    await expect(phone.locator('#dialog').locator('.cert')).toHaveCount(4);
    await expect(phone.getByTestId('cert-count')).toContainText('4 of 4');
    await expect(phone.locator('.buy-one')).toHaveText('Buy 1 · £110');
    await expect(phone.locator('.forecast')).toContainText('£80 per certificate');
    await phone.locator('.browse button').first().tap();
    await expect(phone.getByRole('heading', { name: COMPANIES[0].name })).toBeVisible();
    await phone.locator('.browse button').nth(4).tap();
    await phone.waitForTimeout(900);
    await shot(phone, 'phone-certificates');
    await dismiss(phone);
    await phone.locator('.seat').first().tap();
    await expect(phone.locator('#dialog').getByText('Net worth')).toBeVisible();
    await expect(phone.locator('.wallet .note-100')).toHaveAccessibleName('6 × £100');
    await shot(phone, 'phone-player');
    await dismiss(phone);
    await phone.setViewportSize({ width: 320, height: 640 });
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await phone.setViewportSize({ width: 390, height: 664 });

    await buyOne(actor, /Redcap Railways,/);
    await buyOne(actor, /Redcap Railways,/);
    await expect(actor.getByTestId('cert-count')).toContainText('2 of 4');
    await expect(actor.locator('.browse .remaining').first()).toHaveText('2 left');
    await actor.waitForTimeout(500);
    await shot(actor, 'certificates-after-buying');
    await dismiss(actor);
    await expect(actor.locator('#main').getByTestId('cash')).toHaveText('£380');
    await match(pages, contexts, base, code, 'playing');
    for (const page of pages) await expect(page.locator('.ticker')).toContainText('bought 1 × Redcap Railways');
    const watcher = pages[(opener + 1) % 3];
    await openCompany(watcher, /Redcap Railways,/);
    await expect(watcher.locator('#dialog').locator('.cert.taken')).toHaveCount(2);
    await expect(watcher.locator('#dialog').locator('.stub-owner').first()).toHaveText(['Ada', 'Ben', 'Cleo'][opener]);
    await expect(watcher.locator('#dialog').getByRole('button', { name: /^Buy certificate/ }).first()).toBeDisabled();
    await dismiss(watcher);

    await contexts[opener].setOffline(true);
    await actor.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(actor.getByText(/Reconnecting/).first()).toBeVisible();
    await expect(actor.getByRole('button', { name: 'Roll dice & end turn' })).toBeDisabled();
    await stop();
    await start();
    await contexts[opener].setOffline(false);
    await actor.reload();
    await expect(actor.locator('.offline')).toHaveCount(0, { timeout: 10_000 });
    await actor.getByRole('button', { name: 'Your portfolio' }).click();
    await expect(actor.locator('#dialog').getByTestId('holding-0')).toHaveText('2');
    await dismiss(actor);
    const recovered = await match(pages, contexts, base, code, 'playing');
    expect(recovered[0].turn?.id).toBe(first.turn?.id);
    expect(recovered[2].you).toBe(mobile.you);
    await openCompany(actor, /Redcap Railways,/);
    await actor.locator('#dialog').getByRole('button', { name: /^Sell certificate/ }).first().click();
    await expect(actor.locator('#dialog').locator('.cert.mine')).toHaveCount(1);
    await dismiss(actor);
    await expect(actor.locator('#main').getByTestId('cash')).toHaveText('£480');
    await match(pages, contexts, base, code, 'playing');

    await actor.getByRole('button', { name: 'Roll dice & end turn' }).click();
    await expect.poll(async () => (await state(contexts[0], base, code)).turn?.id).not.toBe(first.turn!.id);
    await host.waitForTimeout(700);
    await shot(host, 'dice');

    let sawNews = false;
    for (let round = 1; round <= 2; round++) {
      for (let turn = 0; turn < 150; turn++) {
        const current = await state(contexts[0], base, code);
        expect(current.round).toBe(round);
        if (current.phase !== 'playing') break;
        if (round === 2 && turn === 0) expect(current.turn?.player).not.toBe(first.turn?.player);
        const mover = pages[ids.indexOf(current.turn!.player)];
        if (current.hold) {
          // Everyone closes the market news card; play carries on once all three have.
          for (const page of pages) {
            const card = page.locator('#news-layer .news-card');
            await expect(card).toBeVisible({ timeout: 15_000 });
            await expect(card.locator('.news-moves li').first()).toBeVisible();
            if (!sawNews) { sawNews = true; await shot(page, 'news-card'); }
            await card.getByRole('button', { name: 'Got it' }).click();
          }
          await expect.poll(async () => (await state(contexts[0], base, code)).hold).toBeNull();
        }
        // The first roll can land on C. Acknowledge it on all seats before opening settings.
        if (round === 1 && turn === 0) {
          for (const page of [host, phone]) await setSwitch(page, 'Reduced motion', true);
        }
        const roll = mover.getByRole('button', { name: 'Roll dice & end turn' });
        await expect(roll).toBeEnabled({ timeout: 8000 });
        await roll.click();
        await expect.poll(async () => (await state(contexts[0], base, code)).turn?.id).not.toBe(current.turn!.id);
      }
      const held = await state(contexts[0], base, code);
      if (held.hold) for (const page of pages) {
        const got = page.locator('#news-layer').getByRole('button', { name: 'Got it' });
        await expect(got).toBeVisible({ timeout: 15_000 });
        await got.click();
      }
      const settled = await match(pages, contexts, base, code, round === 1 ? 'closing' : 'finished');
      expect(settled[0].summary?.round).toBe(round);
      expect(settled[0].stocks.every(stock => stock.traveller === stock.price / 10 && !stock.moved)).toBe(true);
      for (const page of pages) await expect(page.locator('#dialog').getByRole('heading', { name: 'Market close' })).toBeVisible({ timeout: 20_000 });
      if (round === 1) await shot(phone, 'phone-close');
      if (round === 2) {
        for (const page of pages) await expect(page.locator('#dialog').getByTestId('scorecard').locator('li')).toHaveCount(3);
        await shot(phone, 'phone-final-leaderboard');
      }
      await dismiss(host);
      await dismiss(second);
      await dismiss(phone);
      await host.getByRole('button', { name: 'Activity' }).click();
      await host.locator('#dialog').getByRole('button', { name: 'View market close' }).first().click();
      await expect(host.locator('#dialog').getByRole('heading', { name: 'Market close' })).toBeVisible();
      await dismiss(host);
      if (round === 1) await expect.poll(async () => (await state(contexts[0], base, code)).round, { timeout: 16_000 }).toBe(2);
    }
    const winner = await host.getByTestId('winner').textContent();
    await expect(second.getByTestId('winner')).toHaveText(winner!);
    await expect(phone.getByTestId('winner')).toHaveText(winner!);
    await expect(host.locator('#main').getByTestId('scorecard').locator('li')).toHaveCount(3);
    await expect(host.locator('#main').getByTestId('scorecard').locator('li').first()).toContainText(winner!.replace(/ (wins|share the win)$/, '').split(' & ')[0]);
    await host.getByRole('button', { name: 'Rematch' }).click();
    for (const page of pages) {
      await expect(page.getByTestId('room-code')).toHaveText(displayCode(code));
      await expect(page.getByTestId('winner')).toHaveText(winner!);
    }
    await host.getByRole('button', { name: 'Start match' }).click();
    await expect(host.locator('#main').getByTestId('cash')).toHaveText('£600');
    const rematch = await match(pages, contexts, base, code, 'playing');
    expect(rematch[0].result).toBeNull();
    expect(rematch[0].stocks.every(stock => stock.price === 100 && stock.supply === 4)).toBe(true);
    expect(exceptions).toEqual([]);
  } finally {
    await Promise.all(contexts.map(ctx => ctx.close()));
    await stop();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('solo play goes straight to the board and restores the same seat from the start screen', async ({ browser }) => {
  test.setTimeout(30_000);
  test.skip(Boolean(process.env.MARKET_LIVE_URL), 'Local bot test');
  const directory = mkdtempSync(join(tmpdir(), 'slump-bots-'));
  const edition = COMPANIES.map(c => 'Company ' + c.letter);
  writeFileSync(join(directory, 'flutter-companies.json'), JSON.stringify(edition));
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['src/server.ts'], {
    env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DATABASE_PATH: join(directory, 'bots.sqlite'), SLUMP_BOT_PACE: '0.15' },
    stdio: 'ignore',
  });
  const context = await browser.newContext({ ...touchPhone, reducedMotion: 'reduce' });
  try {
    await expect.poll(async () => { try { return (await fetch(base + '/healthz')).status; } catch { return 0; } }, { timeout: 8000 }).toBe(200);
    const page = await context.newPage();
    await page.goto(base);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByLabel('Room code')).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Open lobby' })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.SLUMP_SHOTS) await page.screenshot({ path: join(process.env.SLUMP_SHOTS, 'phone-setup.png') });
    await page.getByRole('button', { name: 'Change avatar' }).click();
    await expect(page.locator('.guest-cast button')).toHaveCount(21);
    await page.getByRole('button', { name: 'Character 21' }).click();
    await page.getByLabel('Room code').press('Enter');
    await expect(page.getByRole('status')).toContainText('Enter the room code');
    await expect(page.getByRole('button', { name: /Play solo/ })).toBeInViewport();
    await page.getByRole('button', { name: /Play solo/ }).click();
    await expect(page.getByTestId('turn-status')).toBeVisible();
    const code = normaliseCode(new URL(page.url()).searchParams.get('room')!);
    const game = await state(context, base, code);
    expect(game.phase).toBe('playing');
    expect(game.public).toBe(false);
    expect(game.settings).toMatchObject({ cash: 300, target: 600 });
    await expect(page.locator('.quotes button').first()).toHaveAccessibleName(/^Company A, £100/);
    const tv = await context.request.get(base + '/tv/' + code);
    expect(await tv.text()).toContain(edition.join('|'));
    expect(game.players.find(p => p.id === game.you)?.portrait).toBe(20);
    await expect(page.locator('.avatars .cast.col-6.row-2')).toBeVisible();
    expect(game.players.map(p => p.bot)).toEqual([undefined, 'medium']);
    await page.goto(base);
    await page.getByRole('link', { name: /Resume/ }).click();
    await expect(page.getByTestId('turn-status')).toBeVisible();
    expect((await state(context, base, code)).you).toBe(game.you);
  } finally {
    await context.close();
    server.kill();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('one player and two bots play a round on their own', async ({ browser }) => {
  test.setTimeout(120_000);
  test.skip(Boolean(process.env.MARKET_LIVE_URL), 'Local bot test');
  const directory = mkdtempSync(join(tmpdir(), 'slump-bots-'));
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['src/server.ts'], {
    env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DATABASE_PATH: join(directory, 'bots.sqlite'), SLUMP_BOT_PACE: '0.15' },
    stdio: 'ignore',
  });
  const context = await browser.newContext({ ...touchPhone, reducedMotion: 'reduce' });
  try {
    await expect.poll(async () => { try { return (await fetch(base + '/healthz')).status; } catch { return 0; } }, { timeout: 8000 }).toBe(200);
    const page = await context.newPage();
    const code = await create(page, base);
    await page.getByRole('button', { name: '+ Easy' }).click();
    await page.getByRole('button', { name: '+ Extreme' }).click();
    await expect(page.getByText('3 / 8')).toBeVisible();
    await page.getByLabel('Maximum rounds').fill('1');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await page.getByRole('button', { name: 'Start match' }).click();
    await expect(page.getByTestId('turn-status')).toBeVisible();
    for (let i = 0; i < 400; i++) {
      const room = await state(context, base, code);
      if (room.phase === 'finished') break;
      if (room.turn?.player === room.you) {
        const roll = page.getByRole('button', { name: 'Roll dice & end turn' });
        await expect(roll).toBeEnabled({ timeout: 8000 });
        await roll.click();
      }
      await page.waitForTimeout(400);
    }
    await expect(page.getByTestId('winner')).toBeVisible({ timeout: 20_000 });
  } finally {
    await context.close();
    const closed = once(server, 'exit');
    server.kill();
    await closed;
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the TV screen shows the lobby, the live game and the final podium without taking a seat', async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const directory = mkdtempSync(join(tmpdir(), 'slump-tv-'));
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['src/server.ts'], {
    env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DATABASE_PATH: join(directory, 'tv.sqlite'), SLUMP_BOT_PACE: '0.15' },
    stdio: 'ignore',
  });
  const phoneContext = await browser.newContext({ ...touchPhone, reducedMotion: 'reduce' });
  const tvContext = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const snap = async (page: Page, name: string) => {
    const body = await page.screenshot();
    await testInfo.attach(name, { body, contentType: 'image/png' });
    if (process.env.SLUMP_SHOTS) await page.screenshot({ path: join(process.env.SLUMP_SHOTS, name + '.png') });
  };
  try {
    await expect.poll(async () => { try { return (await fetch(base + '/healthz')).status; } catch { return 0; } }, { timeout: 8000 }).toBe(200);
    const phone = await phoneContext.newPage();
    const code = await create(phone, base);
    await expect(phone.getByTestId('tv-link')).toHaveAttribute('href', '/tv/' + displayCode(code));
    const tv = await tvContext.newPage();
    await tv.goto(base + '/tv/' + displayCode(code));
    await expect(tv).toHaveTitle('Flutter TV');
    await expect(tv.getByTestId('tv-code')).toHaveText(displayCode(code));
    await expect(tv.getByRole('img', { name: 'QR code to join this room' })).toBeVisible();
    await phone.getByRole('button', { name: '+ Easy' }).click();
    await phone.getByRole('button', { name: '+ Hard' }).click();
    await expect(tv.locator('.tv-roster li')).toHaveCount(3);
    await snap(tv, 'tv-lobby');
    // The TV never takes a seat.
    expect((await state(phoneContext, base, code)).players).toHaveLength(3);
    expect((await (await fetch(base + '/api/watch/' + code + '/state')).json()).you).toBe('');
    await phone.getByLabel('Maximum rounds').fill('1');
    await phone.getByRole('button', { name: 'Save settings' }).click();
    await phone.getByRole('button', { name: 'Start match' }).click();
    await expect(tv.getByTestId('tv-leaderboard').locator('li')).toHaveCount(3);
    await expect(tv.locator('.tv-stock')).toHaveCount(6);
    await expect(tv.locator('#tv-status')).toContainText('Round 1 of 1');
    let bought = false;
    for (let i = 0; i < 400; i++) {
      const room = await state(phoneContext, base, code);
      if (room.phase === 'finished') break;
      if (room.turn?.player === room.you && !room.hold) {
        if (!bought) {
          await buyOne(phone, /Redcap Railways,/);
          await dismiss(phone);
          await expect(tv.locator('.tv-flash')).toContainText('Ada bought 1 × Redcap Railways');
          await expect(tv.locator('.tv-stock .remaining').first()).toHaveText((room.stocks[0].supply - 1) + ' left');
          await snap(tv, 'tv-game');
          bought = true;
        }
        const roll = phone.getByRole('button', { name: 'Roll dice & end turn' });
        await expect(roll).toBeEnabled({ timeout: 8000 });
        await roll.click();
      }
      await phone.waitForTimeout(400);
    }
    expect(bought).toBe(true);
    await expect(tv.getByTestId('tv-winner')).toBeVisible({ timeout: 30_000 });
    await expect(tv.getByTestId('tv-podium').locator('.step')).toHaveCount(3);
    await tv.waitForTimeout(1500);
    await snap(tv, 'tv-podium');
    await tv.getByRole('button', { name: 'Switch light or dark mode' }).click();
    await expect(tv.locator('.tv')).toHaveAttribute('data-theme', 'light');
    await snap(tv, 'tv-podium-light');
  } finally {
    await phoneContext.close();
    await tvContext.close();
    const closed = once(server, 'exit');
    server.kill();
    await closed;
    rmSync(directory, { recursive: true, force: true });
  }
});

test('two independent browser sessions see the same production trade', async ({ browser }) => {
  const base = process.env.MARKET_LIVE_URL;
  test.skip(!base, 'Set MARKET_LIVE_URL for the deployed site');
  const contexts = [await browser.newContext(), await browser.newContext(touchPhone)];
  try {
    const pages = await Promise.all(contexts.map(ctx => ctx.newPage()));
    const code = await create(pages[0], base!);
    await joinRoom(pages[1], base!, code, 'Ben', true);
    const name = (await pages[0].locator('meta[name="flutter-companies"]').getAttribute('content'))!.split('|')[0];
    await pages[0].getByLabel('Starting cash (£)').fill('600');
    await pages[0].getByLabel('Target wealth (£)').fill('1200');
    await pages[0].getByRole('button', { name: 'Save settings' }).click();
    await pages[0].getByRole('button', { name: 'Start match' }).click();
    for (const page of pages) await expect(page.getByTestId('turn-status')).toBeVisible();
    const initial = await match(pages, contexts, base!, code, 'playing');
    const active = pages[initial.findIndex(p => p.you === p.turn!.player)];
    await buyOne(active, new RegExp('^' + name.replaceAll('.', '\\.') + ','));
    await dismiss(active);
    for (const page of pages) await expect(page.locator('.ticker')).toContainText('bought 1 × ' + name);
    const final = await match(pages, contexts, base!, code, 'playing');
    expect(final[0].stocks[0].supply).toBe(2);
    expect(final[0].players.find(player => player.id === final[0].turn!.player)?.cash).toBe(490);
  } finally {
    await Promise.all(contexts.map(ctx => ctx.close()));
  }
});

test('mobile quotes distinguish shares held from a sold-out company and update when sold back', async ({ browser }) => {
  test.skip(Boolean(process.env.MARKET_LIVE_URL), 'Local stock test');
  const directory = mkdtempSync(join(tmpdir(), 'slump-supply-'));
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['src/server.ts'], {
    env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', PORT: String(port), DATABASE_PATH: join(directory, 'test.sqlite') },
    stdio: 'ignore',
  });
  const contexts = await Promise.all([0, 1].map(() => browser.newContext({
    ...touchPhone, viewport: { width: 320, height: 568 }, reducedMotion: 'reduce',
  })));
  try {
    await expect.poll(async () => fetch(base + '/healthz').then(r => r.status, () => 0)).toBe(200);
    const pages = await Promise.all(contexts.map(async context => {
      await context.addInitScript(() => localStorage.setItem('mf-board', 'flat'));
      return context.newPage();
    }));
    const code = await create(pages[0], base);
    await joinRoom(pages[1], base, code, 'Ben');
    await pages[0].getByLabel('Starting cash (£)').fill('500');
    await pages[0].getByRole('button', { name: 'Save settings' }).click();
    await pages[0].getByRole('button', { name: 'Start match' }).click();
    await expect(pages[0].getByTestId('turn-status')).toBeVisible();
    const room = await state(contexts[0], base, code);
    const actor = pages[room.turn!.player === room.you ? 0 : 1];
    await actor.locator('.quotes button').first().tap();
    for (let count = 2; count >= 0; count--) {
      await actor.locator('.buy-one').tap();
      await expect(actor.locator('.browse .remaining').first()).toHaveText(count + ' left');
    }
    await expect(actor.locator('.buy-one')).toBeDisabled();
    await dismiss(actor);
    await expect(actor.locator('.quote-letter em')).toHaveText('3 held');
    for (const page of pages) {
      await expect(page.locator('.quotes .remaining.empty')).toHaveText('0 left');
      await expect(page.locator('.quotes .remaining.empty')).toBeInViewport({ ratio: 1 });
    }
    await actor.locator('.quotes button').first().tap();
    await actor.locator('.sell-one').tap();
    await expect(actor.locator('.browse .remaining').first()).toHaveText('1 left');
    await dismiss(actor);
    for (const page of pages) await expect(page.locator('.quotes .remaining').first()).toHaveText('1 left');
  } finally {
    await Promise.all(contexts.map(context => context.close()));
    server.kill();
    rmSync(directory, { recursive: true, force: true });
  }
});
