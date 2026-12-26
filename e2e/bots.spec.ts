import { expect, test } from '@playwright/test';
import { Client, finish } from './online';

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
  // The page still holds the last match until the first snapshot of this one.
  await expect.poll(async () => (await a.state()).fighters.length).toBe(6);
  await a.page.keyboard.down('Tab');
  await expect(a.page.locator('.m-board .s-bot')).toHaveCount(5);
  await a.page.screenshot({ path: 'test-results/bots-match.png' });
  await a.page.keyboard.up('Tab');
  await finish([a, b]);
});
