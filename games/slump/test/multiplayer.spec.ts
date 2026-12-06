import { test, expect, devices } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { displayCode, normaliseCode } from '../src/shared.ts';
import type { Snapshot } from '../src/shared.ts';

const { defaultBrowserType: _mobileBrowser, ...touchPhone } = devices['iPhone 13'];

async function create(page: Page, base: string) {
  await page.goto(base);
  await expect(page).toHaveTitle('Boom & Slump');
  await page.getByRole('button', { name: 'Create Game' }).click();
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
    await page.getByRole('button', { name: 'Join Game' }).click();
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
  const modal = page.getByRole('dialog');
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
    for (const [slot, stock] of all[index].stocks.entries()) {
      await expect(page.getByTestId('price-' + slot)).toHaveText('£' + stock.price);
    }
  }
  return all;
}

/** Opens a company's certificate fan (if needed) and buys one certificate. */
async function buyOne(page: Page, company: RegExp, cashAfter: number) {
  const dialog = page.getByRole('dialog');
  if (!await dialog.isVisible()) await page.getByRole('button', { name: company }).click();
  await expect(dialog.locator('.cert').first()).toBeVisible();
  const mine = await dialog.locator('.cert.mine').count();
  await dialog.getByRole('button', { name: /^Buy certificate/ }).first().click();
  await expect(dialog.getByTestId('cash-after')).toHaveText('£' + cashAfter);
  await dialog.getByRole('button', { name: 'Confirm buy' }).click();
  await expect(dialog.locator('.cert.mine')).toHaveCount(mine + 1);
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
  const directory = mkdtempSync(join(tmpdir(), 'boom-slump-browser-'));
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
  try {
    await start();
    contexts.push(
      await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] }),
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
    await host.waitForTimeout(1200);
    await host.screenshot({ path: testInfo.outputPath('landing-lobby.png') });
    await host.getByRole('button', { name: 'Copy code' }).click();
    expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(displayCode(code));
    await host.getByRole('button', { name: 'Copy invite link' }).click();
    const invite = await host.evaluate(() => navigator.clipboard.readText());
    expect(invite).toBe(base + '/?room=' + displayCode(code));
    await joinRoom(second, base, code, 'Ben');
    await joinRoom(phone, new URL(invite).origin, code, 'Cleo', true);
    await expect(host.getByText('3 / 8')).toBeVisible();
    await expect(host.getByLabel('Turn time')).toHaveValue('0');
    await expect(phone.getByRole('button', { name: 'Start match' })).toHaveCount(0);
    await host.getByLabel('Starting cash (£)').fill('600');
    await host.getByLabel('Target wealth (£)').fill('10000');
    await host.getByLabel('Maximum rounds').fill('2');
    await host.getByRole('button', { name: 'Save settings' }).click();
    await expect(second.getByLabel('Starting cash (£)')).toHaveValue('600');
    await expect(phone.getByLabel('Turn time')).toHaveValue('0');
    await host.getByRole('button', { name: 'Start match' }).click();
    for (const page of pages) await expect(page.getByTestId('turn-status')).toBeVisible();

    const [first, , mobile] = await match(pages, contexts, base, code, 'playing');
    expect(first.stocks.every(stock => stock.total === 4 && stock.supply === 4 && stock.price === 100)).toBe(true);
    expect(first.turn?.deadline).toBeNull();
    for (const page of pages) {
      await expect(page.getByText('Live', { exact: true })).toBeVisible();
      await expect(page.getByText('Connecting to the exchange…')).toHaveCount(0);
    }
    await expect(host.locator('#board-slot canvas')).toHaveCount(1);
    await expect(phone.locator('#board-slot canvas')).toHaveCount(1);
    await expect(second.getByTestId('trading-board')).toBeVisible();
    await expect(second.locator('#board-slot canvas')).toHaveCount(0);
    await expect(second.locator('.price-peg[data-peg]')).toHaveCount(6);
    await expect(second.locator('.traveller-peg[data-peg]')).toHaveCount(6);
    await expect(second.locator('.cell.slump')).toHaveCount(12);
    await expect(second.locator('.cell.news')).toHaveCount(18);
    await expect(second.getByRole('button', { name: 'Reduced motion' })).toHaveAttribute('aria-pressed', 'true');
    const ids = (await Promise.all(contexts.map(ctx => state(ctx, base, code)))).map(room => room.you);
    const opener = ids.indexOf(first.turn!.player);
    const actor = pages[opener];
    await expect(actor.locator('.banner.turn.mine')).toContainText('Buy or sell any shares before you roll');
    await host.waitForTimeout(1500);
    await host.screenshot({ path: testInfo.outputPath('exchange.png') });
    await testInfo.attach('Desktop 3D board', { path: testInfo.outputPath('exchange.png'), contentType: 'image/png' });
    await second.screenshot({ path: testInfo.outputPath('flat.png') });
    await testInfo.attach('Flat board', { path: testInfo.outputPath('flat.png'), contentType: 'image/png' });

    await phone.getByRole('button', { name: /Bluewater Shipping,.*4 of 4/ }).tap();
    await expect(phone.getByRole('heading', { name: 'Bluewater Shipping' })).toBeVisible();
    await expect(phone.getByRole('dialog').locator('.cert')).toHaveCount(4);
    await expect(phone.getByTestId('cert-count')).toContainText('4 of 4');
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await phone.waitForTimeout(900);
    await phone.screenshot({ path: testInfo.outputPath('touch-certs.png'), scale: 'css' });
    await testInfo.attach('Touch certificates', { path: testInfo.outputPath('touch-certs.png'), contentType: 'image/png' });
    await dismiss(phone);
    await phone.screenshot({ path: testInfo.outputPath('touch.png'), scale: 'css' });
    await testInfo.attach('Touch board', { path: testInfo.outputPath('touch.png'), contentType: 'image/png' });
    await phone.locator('.seat').first().tap();
    await expect(phone.getByRole('heading', { name: /portfolio/ })).toBeVisible();
    await dismiss(phone);
    await phone.setViewportSize({ width: 320, height: 640 });
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await phone.setViewportSize({ width: 390, height: 664 });

    await buyOne(actor, /Redcap Railways,/, 498);
    await buyOne(actor, /Redcap Railways,/, 396);
    await expect(actor.getByTestId('cert-count')).toContainText('2 of 4');
    await actor.screenshot({ path: testInfo.outputPath('certs.png') });
    await testInfo.attach('Certificates after buying', { path: testInfo.outputPath('certs.png'), contentType: 'image/png' });
    await dismiss(actor);
    await expect(actor.locator('#main').getByTestId('cash')).toHaveText('£396');
    await match(pages, contexts, base, code, 'playing');
    for (const page of pages) await expect(page.getByText(/bought 1 × Redcap Railways/).first()).toBeVisible();
    const watcher = pages[(opener + 1) % 3];
    await watcher.getByRole('button', { name: /Redcap Railways,/ }).click();
    await expect(watcher.getByRole('dialog').locator('.cert.taken')).toHaveCount(2);
    await expect(watcher.getByRole('dialog').locator('.corner-owner').first()).toHaveText(['Ada', 'Ben', 'Cleo'][opener]);
    await expect(watcher.getByRole('dialog').getByRole('button', { name: /^Buy certificate/ }).first()).toBeDisabled();
    await dismiss(watcher);

    await contexts[opener].setOffline(true);
    await actor.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(actor.getByText('Reconnecting', { exact: true })).toBeVisible();
    await expect(actor.getByRole('button', { name: 'Roll dice & end turn' })).toBeDisabled();
    await stop();
    await start();
    await contexts[opener].setOffline(false);
    await actor.reload();
    await expect(actor.getByText('Live', { exact: true })).toBeVisible();
    await actor.getByRole('button', { name: 'Your portfolio', exact: true }).click();
    await expect(actor.getByRole('dialog').getByTestId('holding-0')).toHaveText('2');
    await dismiss(actor);
    const recovered = await match(pages, contexts, base, code, 'playing');
    expect(recovered[0].turn?.id).toBe(first.turn?.id);
    expect(recovered[2].you).toBe(mobile.you);
    await actor.getByRole('button', { name: /Redcap Railways,/ }).click();
    await actor.getByRole('dialog').getByRole('button', { name: /^Sell certificate/ }).first().click();
    await expect(actor.getByTestId('cash-after')).toHaveText('£494');
    await actor.getByRole('button', { name: 'Confirm sell' }).click();
    await expect(actor.getByRole('dialog').locator('.cert.mine')).toHaveCount(1);
    await dismiss(actor);
    await expect(actor.locator('#main').getByTestId('cash')).toHaveText('£494');
    await match(pages, contexts, base, code, 'playing');

    // The first roll animates the dice for everyone; then switch animation off to keep the test quick.
    await actor.getByRole('button', { name: 'Roll dice & end turn' }).press('Enter');
    await expect.poll(async () => (await state(contexts[0], base, code)).turn?.id).not.toBe(first.turn!.id);
    await host.waitForTimeout(700);
    await host.screenshot({ path: testInfo.outputPath('dice.png') });
    await testInfo.attach('Dice in flight', { path: testInfo.outputPath('dice.png'), contentType: 'image/png' });
    await host.waitForTimeout(3000);
    await host.screenshot({ path: testInfo.outputPath('dice-landed.png') });
    await testInfo.attach('Dice landed', { path: testInfo.outputPath('dice-landed.png'), contentType: 'image/png' });
    for (const page of [host, phone]) {
      const motion = page.locator('[data-do="motion"]');
      if (await motion.getAttribute('aria-pressed') !== 'true') await motion.click();
    }

    for (let round = 1; round <= 2; round++) {
      for (let turn = 0; turn < 150; turn++) {
        const current = await state(contexts[0], base, code);
        expect(current.round).toBe(round);
        if (current.phase !== 'playing') break;
        if (round === 2 && turn === 0) expect(current.turn?.player).not.toBe(first.turn?.player);
        const mover = pages[ids.indexOf(current.turn!.player)];
        const roll = mover.getByRole('button', { name: 'Roll dice & end turn' });
        await expect(roll).toBeEnabled({ timeout: 8000 });
        await roll.press('Enter');
        await expect.poll(async () => (await state(contexts[0], base, code)).turn?.id).not.toBe(current.turn!.id);
      }
      const settled = await match(pages, contexts, base, code, round === 1 ? 'closing' : 'finished');
      expect(settled[0].summary?.round).toBe(round);
      expect(settled[0].stocks.every(stock => stock.traveller === stock.price / 10 && !stock.moved)).toBe(true);
      for (const page of pages) await expect(page.getByRole('dialog').getByRole('heading', { name: 'Market close' })).toBeVisible({ timeout: 8000 });
      if (round === 1) {
        await host.screenshot({ path: testInfo.outputPath('close.png') });
        await testInfo.attach('Market close', { path: testInfo.outputPath('close.png'), contentType: 'image/png' });
      }
      await dismiss(host);
      await expect(second.getByRole('dialog')).toBeVisible();
      await dismiss(second);
      await dismiss(phone);
      await host.getByRole('button', { name: 'View market close' }).first().click();
      await expect(host.getByRole('dialog')).toBeVisible();
      await dismiss(host);
      if (round === 1) await expect.poll(async () => (await state(contexts[0], base, code)).round, { timeout: 16_000 }).toBe(2);
    }
    const winner = await host.getByTestId('winner').textContent();
    await expect(second.getByTestId('winner')).toHaveText(winner!);
    await expect(phone.getByTestId('winner')).toHaveText(winner!);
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

test('two independent browser sessions see the same production trade', async ({ browser }) => {
  const base = process.env.MARKET_LIVE_URL;
  test.skip(!base, 'Set MARKET_LIVE_URL for the deployed site');
  const contexts = [await browser.newContext(), await browser.newContext(touchPhone)];
  try {
    const pages = await Promise.all(contexts.map(ctx => ctx.newPage()));
    const code = await create(pages[0], base!);
    await joinRoom(pages[1], base!, code, 'Ben', true);
    await pages[0].getByLabel('Starting cash (£)').fill('600');
    await pages[0].getByRole('button', { name: 'Save settings' }).click();
    await pages[0].getByRole('button', { name: 'Start match' }).click();
    for (const page of pages) await expect(page.getByTestId('turn-status')).toBeVisible();
    const initial = await match(pages, contexts, base!, code, 'playing');
    const active = pages[initial.findIndex(p => p.you === p.turn!.player)];
    await buyOne(active, /Redcap Railways,/, 498);
    await dismiss(active);
    for (const page of pages) await expect(page.getByText(/bought 1 × Redcap Railways/)).toBeVisible();
    const final = await match(pages, contexts, base!, code, 'playing');
    expect(final[0].stocks[0].supply).toBe(2);
    expect(final[0].players.find(player => player.id === final[0].turn!.player)?.cash).toBe(498);
  } finally {
    await Promise.all(contexts.map(ctx => ctx.close()));
  }
});
