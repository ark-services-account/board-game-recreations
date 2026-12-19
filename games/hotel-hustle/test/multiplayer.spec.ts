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

const { defaultBrowserType: _mobileBrowser, ...phone } = devices['iPhone 13'];
const landscape = { ...phone, viewport: { width: 844, height: 390 } };

let server: ChildProcess;
let base = '';
let directory = '';

test.beforeAll(async () => {
  const port = await new Promise<number>(resolve => {
    const probe = createServer().listen(0, () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
  directory = mkdtempSync(join(tmpdir(), 'hotel-hustle-browser-'));
  base = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath, ['src/server.ts'], {
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATABASE_PATH: join(directory, 'game.sqlite'), HOTEL_BOT_PACE: '0.15' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await once(server.stdout!, 'data');
});

test.afterAll(async () => {
  server.kill('SIGTERM');
  await once(server, 'exit').catch(() => undefined);
  rmSync(directory, { recursive: true, force: true });
});

async function create(page: Page, name: string) {
  await page.goto(base);
  await expect(page).toHaveTitle('Hotel Hustle');
  await page.getByRole('button', { name: 'Create game' }).click();
  await page.getByLabel('Your name').fill(name);
  await page.locator('#entry').getByRole('button', { name: 'Create game' }).click();
  await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
  const code = (await page.getByTestId('room-code').textContent())!;
  expect(code).toMatch(/^[2-9A-Z]{3}-[2-9A-Z]{3}$/);
  return normaliseCode(code);
}

async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(base + '/?room=' + displayCode(code));
  await expect(page.getByLabel('Room code')).toHaveValue(displayCode(code));
  await page.getByLabel('Your name').fill(name);
  await page.locator('#entry').getByRole('button', { name: 'Join game' }).click();
  await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
}

const state = async (context: BrowserContext, code: string) => {
  const result = await context.request.get(base + '/api/rooms/' + code + '/state');
  expect(result.ok()).toBeTruthy();
  return await result.json() as Snapshot;
};

/** Closes whatever sheet is open: skip the square's offer, or just close it. */
async function closeSheet(page: Page) {
  const dialog = page.locator('#dialog');
  if (!await dialog.isVisible()) return;
  const skip = dialog.locator('[data-do="pass"]');
  if (await skip.count()) await skip.first().click();
  else await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
}

/** Waits for this player's turn, rolls, buys land if offered, and ends the turn. Returns what was done. */
async function playTurn(page: Page) {
  const roll = page.locator('.dock [data-do="roll"]');
  await expect(roll).toBeEnabled({ timeout: 45_000 });
  await roll.click();
  const end = page.locator('.dock [data-do="end"]');
  const dialog = page.locator('#dialog');
  let bought = false;
  // The page may open the square's sheet a moment after landing, so keep closing sheets until End turn goes through.
  await expect(async () => {
    if (await dialog.isVisible()) {
      const buy = dialog.locator('[data-do="buy"]:not([disabled])');
      if (await buy.count()) { await buy.first().click(); bought = true; } else await closeSheet(page);
    }
    await expect(end).toBeEnabled({ timeout: 1000 });
    await page.waitForTimeout(300);
    if (await dialog.isVisible()) throw new Error('A sheet opened again');
    await end.click({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  return { bought };
}

test('two players and a bot: lobby, invite, 3D board, turns and matching state', async ({ browser }) => {
  test.setTimeout(150_000);
  const host = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const guest = await browser.newContext(landscape);
  // Two software-rendered 3D boards in one test browser starve each other; the guest uses the flat map.
  await guest.addInitScript(() => { try { localStorage.setItem('hh-board', 'flat'); } catch { /* ignore */ } });
  const a = await host.newPage();
  const b = await guest.newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', error => errors.push(String(error)));
  const code = await create(a, 'Ada');
  await joinRoom(b, code, 'Ben');
  await expect(a.locator('.seat-card:not(.empty)')).toHaveCount(2);
  await a.locator('.seat-card.empty [data-do="add-bot"][data-value="easy"]').first().click();
  await expect(a.locator('.seat-card:not(.empty)')).toHaveCount(3);
  await a.locator('[data-do="cash-up"]').click();
  await expect(a.getByTestId('cash-setting')).toHaveText('£13,000');
  await expect(b.getByTestId('cash-setting')).toHaveText('£13,000');
  await expect(b.locator('[data-do="start"]')).toHaveCount(0);
  await a.locator('[data-do="start"]').click();
  for (const page of [a, b]) await expect(page.locator('.game')).toBeVisible();
  await expect(a.locator('.board-canvas canvas')).toBeVisible();
  await expect(b.locator('.flat-board svg')).toBeVisible();
  // Each human plays two turns (more after a six); the bot plays in between on the server clock.
  const turns = new Map<string, number>();
  const deadline = Date.now() + 110_000;
  while ([...turns.values()].filter(n => n >= 2).length < 2 && Date.now() < deadline) {
    const room = await state(host, code);
    expect(room.phase).toBe('playing');
    const player = room.players.find(p => p.id === room.turn?.player)!;
    if (player.bot || room.auction) { await a.waitForTimeout(500); continue; }
    await playTurn(player.name === 'Ada' ? a : b);
    turns.set(player.name, (turns.get(player.name) ?? 0) + 1);
  }
  expect([...turns.values()].every(n => n >= 2)).toBe(true);
  const [x, y] = await Promise.all([state(host, code), state(guest, code)]);
  expect(x.sites).toEqual(y.sites);
  expect(x.players.map(p => [p.id, p.cash, p.pos])).toEqual(y.players.map(p => [p.id, p.cash, p.pos]));
  const meA = x.players.find(p => p.id === x.you)!;
  await expect(a.getByTestId('cash')).toHaveText('£' + meA.cash.toLocaleString('en-GB'), { timeout: 15_000 });
  // Tapping a player opens their sheet; the deed of an owned site flips over.
  await a.locator('.avatars .seat').first().click();
  await expect(a.locator('#dialog')).toBeVisible();
  await a.locator('#dialog').getByRole('button', { name: 'Close' }).click();
  // Reloading keeps the seat.
  await b.reload();
  await expect(b.locator('.game')).toBeVisible();
  expect((await state(guest, code)).you).toBe(y.you);
  expect(errors).toEqual([]);
  await host.close();
  await guest.close();
});

test('the flat map works without WebGL, and phones held upright are asked to turn', async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ ...phone });
  await context.addInitScript(() => { try { localStorage.setItem('hh-board', 'flat'); } catch { /* ignore */ } });
  const page = await context.newPage();
  const code = await create(page, 'Cleo');
  await page.locator('[data-do="add-bot"][data-value="hard"]').first().click();
  await expect(page.locator('.seat-card:not(.empty)')).toHaveCount(2);
  await page.locator('[data-do="start"]').click();
  await expect(page.locator('.rotate-hint')).toBeVisible();
  // Starting a game on a touch phone goes full screen; leave it so the test can turn the "phone" sideways.
  await page.evaluate(() => document.fullscreenElement ? document.exitFullscreen() : undefined);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.rotate-hint')).toBeHidden();
  await expect(page.locator('.flat-board svg')).toBeVisible();
  // A square on the map opens its sheet.
  await page.locator('.flat-board [data-do="square"][data-value="1"]').click({ force: true });
  await expect(page.locator('#dialog')).toContainText('Square 1');
  await page.locator('#dialog').getByRole('button', { name: 'Close' }).click();
  await playTurn(page);
  const room = await state(context, code);
  expect(room.activity.some(item => item.type === 'roll' && item.player === room.you)).toBe(true);
  await context.close();
});
