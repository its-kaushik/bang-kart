import { expect, test, type Page } from '@playwright/test';
import { arm, begin, Client, finish, gather } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.setTimeout(75_000);

const help = (c: Client) => c.page.locator('.m-help');
const menu = async (c: Client, button: string) => {
  await c.page.bringToFront();
  await c.page.keyboard.press('Escape');
  await c.page.getByRole('button', { name: button }).click();
};

/** Fails if the first selector's box touches any of the others. */
const clear = async (page: Page, of: string, others: string[]) => {
  const box = async (s: string) => {
    const b = await page.locator(s).first().boundingBox();
    expect(b, s).not.toBeNull();
    return b!;
  };
  const a = await box(of);
  const { width, height } = page.viewportSize()!;
  expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height, `${of} fits the page`).toBe(true);
  for (const s of others) {
    const b = await box(s);
    expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${of} is clear of ${s}`).toBe(true);
  }
};

test('Escape closes Create and Join from a text field, and typing and Enter still work', async ({ browser }) => {
  const c = await Client.open(browser, 'Ravi');
  await c.goto('/');
  const { page } = c;
  for (const [form, field] of [['Create room', 'Your name'], ['Join room', 'Your name'], ['Join room', 'Room code']]) {
    await page.getByRole('button', { name: form }).click();
    await page.getByLabel(field).focus();
    // Driving keys are letters here.
    await page.keyboard.type('wasd r');
    await expect(page.getByLabel(field)).toHaveValue('wasd r');
    await page.keyboard.press('Escape');
    await expect(page.locator('#screens')).toHaveAttribute('data-screen', 'home');
  }
  // Backing out while it is still connecting must not end in a lobby.
  await page.getByRole('button', { name: 'Create room' }).click();
  await page.getByLabel('Your name').fill('Ravi');
  await page.context().setOffline(true);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Connecting…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.context().setOffline(false);
  await page.waitForTimeout(4000);
  await expect(page.locator('#screens')).toHaveAttribute('data-screen', 'home');
  expect(await c.room()).toBeNull();

  await page.getByRole('button', { name: 'Create room' }).click();
  await page.getByLabel('Your name').fill('Ravi');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
  // Escape does not throw anybody out of a lobby.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
  await finish([c], true);
});

test('Escape closes an invitation', async ({ browser }) => {
  const host = await Client.open(browser, 'Ravi');
  const code = await host.create();
  const guest = await Client.open(browser, 'Mia');
  await guest.goto(`/?room=${code}`);
  await expect(guest.page.getByLabel('Your name')).toBeFocused();
  await guest.page.keyboard.press('Escape');
  await expect(guest.page.locator('#screens')).toHaveAttribute('data-screen', 'home');
  await finish([host, guest]);
});

test('host and guest see the controls in the lobby, the countdown and the rematch', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  for (const c of [a, b]) {
    for (const text of ['WASD', 'Arrows', 'Drive', 'Shift', 'Drift (hold in a turn)', 'Boost (hold)', 'Let go of Shift for a free boost', 'Blue', 'Orange', 'Purple', 'Energy pads refill E.', 'Hold E past empty to overboost. Overheat, and you lose all boost for 5 seconds.', 'Earn fuel: ram rivals while boosting, land flips and rolls upright, or jump clear of a rocket.', 'Space', 'Use weapon', 'Find a crate. Most KOs wins. Fewer deaths breaks a tie.']) {
      await expect(c.page.locator('.s-help')).toContainText(text);
    }
    await clear(c.page, '.s-help', ['.s-members', '.s-lobby footer', '.s-labels > span']);
  }
  await a.dev({ do: 'seconds', seconds: 6 });
  await a.page.getByRole('button', { name: 'Start match' }).click();
  for (const c of [a, b]) {
    await expect(help(c)).toBeVisible();
    await expect(c.page.locator('#match .m-count')).toHaveText(/[123]/);
    await clear(c.page, '.m-help', ['#match .m-count', '#match .m-clock', '#match .m-standings', '#hud .weapon', '#hud .health']);
  }
  await Promise.all([a.playing(240), b.playing(240)]);
  for (const c of [a, b]) await expect(help(c)).toBeHidden();
  await a.page.getByRole('button', { name: 'Rematch' }).click({ timeout: 15_000 });
  for (const c of [a, b]) await expect(help(c)).toBeVisible();
  await Promise.all([a.playing(240), b.playing(240)]);
  for (const c of [a, b]) await expect(help(c)).toBeHidden();
  await finish([a, b]);
});

test('a late guest gets help that never takes the wheel or the trigger, and it stays closed once closed', async ({ browser }) => {
  const { all: [a, b], code } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b], 300);
  await a.playing(240);
  const c = await Client.open(browser, 'Zoya', { width: 1024, height: 640 });
  await c.join(code);
  await c.playing();
  await expect(help(c)).toBeVisible();
  await clear(c.page, '.m-help', ['#match .m-clock', '#match .m-standings', '#hud .weapon', '#hud .health']);

  await c.page.bringToFront();
  await a.dev({ do: 'place', member: await c.you(), x: -40, z: 34, yaw: Math.PI / 2 });
  await expect.poll(async () => Math.abs((await c.fighter()).kart.x + 40)).toBeLessThan(0.5);
  await c.page.keyboard.down('w');
  await expect.poll(async () => (await c.fighter()).kart.vx).toBeGreaterThan(6);
  await expect(help(c)).toBeVisible();
  // Closed with the mouse while still driving.
  await help(c).getByRole('button', { name: 'Dismiss controls' }).click();
  await expect(help(c)).toBeHidden();
  expect(await c.page.evaluate(() => kartDev.input().throttle)).toBe(true);
  expect(await c.page.evaluate(() => document.activeElement === document.body)).toBe(true);
  await c.page.keyboard.up('w');

  // Back through the menu, by keyboard alone. Space still fires, and the card stays.
  await c.page.keyboard.press('Escape');
  await c.page.getByRole('button', { name: 'Show controls' }).press('Enter');
  await expect(help(c)).toBeVisible();
  await expect(c.page.locator('#screens')).toHaveAttribute('data-screen', 'none');
  await arm(a, c, 'rocket');
  await c.page.keyboard.press('Space');
  await expect.poll(async () => (await c.fighter()).weapon).toBeNull();
  await expect(help(c)).toBeVisible();
  await menu(c, 'Hide controls');
  await expect(help(c)).toBeHidden();

  // A returning player who closed it is left alone, and can still ask for it.
  await c.page.reload();
  await c.playing();
  await c.page.waitForTimeout(300);
  await expect(help(c)).toBeHidden();
  await menu(c, 'Show controls');
  await expect(help(c)).toBeVisible();
  // One who never closed it has missed the countdown again.
  await b.page.reload();
  await b.playing();
  await expect(help(b)).toBeVisible();
  await finish([a, b, c], true);
});

for (const size of [{ width: 1024, height: 600 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
  test(`the lobby and the menu fit at ${size.width} by ${size.height}`, async ({ browser }) => {
    const a = await Client.open(browser, 'Ravi', size);
    const code = await a.create();
    const b = await Client.open(browser, 'Mia', size);
    await b.join(code);
    await expect(a.page.locator('.s-members li')).toHaveCount(2);
    for (const c of [a, b]) await clear(c.page, '.s-help', ['.s-codebox', '.s-lobby footer', '.s-members', '.s-labels > span']);
    await begin([a, b]);
    await a.page.bringToFront();
    await a.page.keyboard.press('Escape');
    const panel = a.page.locator('.s-pause');
    await expect(panel.getByRole('button', { name: 'Leave match' })).toBeInViewport({ ratio: 1 });
    // The card closes by itself after the countdown, and the open menu keeps up.
    await expect(panel.getByRole('button', { name: 'Show controls' })).toBeInViewport({ ratio: 1 });
    await expect(help(a)).toBeHidden();
    await finish([a, b]);
  });
}
