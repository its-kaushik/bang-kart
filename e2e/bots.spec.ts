import { expect, test } from '@playwright/test';
import { Client, finish, GO } from './online';

test('play vs bots: pick a number and a difficulty, and fight at once', async ({ browser }) => {
  const a = await Client.open(browser, 'Ravi');
  await a.goto('/');
  await a.page.getByRole('button', { name: 'Play vs bots' }).click();
  await a.page.getByLabel('Your name').fill('Ravi');
  for (let i = 0; i < 2; i++) await a.page.getByRole('button', { name: 'More bots' }).click();
  await a.page.getByRole('button', { name: 'Hard', exact: true }).click();
  await a.page.screenshot({ path: 'test-results/bots-solo.png' });
  await a.page.getByRole('button', { name: 'Start match' }).click();
  await a.playing(GO + 240);
  const room = await a.room();
  expect(room.members.filter((m: { bot: string | null }) => m.bot === 'hard')).toHaveLength(7);
  // They really drive.
  const { fighters } = await a.state();
  expect(fighters).toHaveLength(8);
  await a.page.keyboard.down('Tab');
  await expect(a.page.locator('.m-board .s-bot')).toHaveCount(7);
  await a.page.screenshot({ path: 'test-results/bots-match.png' });
  await a.page.keyboard.up('Tab');
  await expect(a.page.locator('.m-net')).toContainText('8 playing');
  await finish([a]);
});

test('two friends fill a room with bots, set them one by one, and see them in the results', async ({ browser }) => {
  const a = await Client.open(browser, 'Ravi');
  const b = await Client.open(browser, 'Mia');
  const code = await a.create();
  await expect(a.page.getByText('You need a friend or a bot to start.')).toBeVisible();
  await a.page.getByRole('button', { name: 'Add bot' }).click();
  await expect(a.page.locator('.s-members li')).toHaveCount(2);
  await expect(a.page.getByRole('button', { name: 'Start match' })).toBeEnabled();
  await b.join(code);
  await a.page.getByRole('button', { name: 'Fill with bots' }).click();
  await expect(a.page.locator('.s-members .s-bot')).toHaveCount(6);
  await expect(a.page.getByRole('button', { name: 'Add bot' })).toBeDisabled();
  await expect(b.page.locator('.s-members .s-bot')).toHaveCount(6);
  await expect(b.page.locator('.s-level')).toHaveCount(0);
  await a.page.locator('.s-level').first().click();
  await expect(a.page.locator('.s-level').first()).toHaveText('Hard');
  await a.page.screenshot({ path: 'test-results/bots-lobby.png' });
  await b.page.screenshot({ path: 'test-results/bots-lobby-guest.png' });
  await a.page.setViewportSize({ width: 390, height: 844 });
  await a.page.screenshot({ path: 'test-results/bots-lobby-narrow.png' });
  await a.page.setViewportSize({ width: 1280, height: 720 });
  await a.page.getByRole('button', { name: 'Easy', exact: true }).first().click();
  await expect(a.page.locator('.s-level').first()).toHaveText('Easy');
  await a.page.locator('.s-members').getByRole('button', { name: /^Remove/ }).last().click();
  await expect(a.page.locator('.s-members li')).toHaveCount(7);
  await a.dev({ do: 'seconds', seconds: 6 });
  await a.page.getByRole('button', { name: 'Start match' }).click();
  await expect(a.page.getByRole('button', { name: 'Rematch' })).toBeEnabled({ timeout: 20_000 });
  await expect(a.page.locator('.s-table .s-bot')).toHaveCount(5);
  await a.page.screenshot({ path: 'test-results/bots-results.png' });
  // With the friend gone, bots are enough for another.
  await b.page.getByRole('button', { name: 'Leave room' }).click();
  await a.page.getByRole('button', { name: 'Rematch' }).click();
  await a.playing();
  await finish([a, b]);
});
