import { expect, test } from '@playwright/test';
import { arm, begin, Client, finish, gather } from './online';

test.setTimeout(75_000);

test('Bellshot Bay: late join, reconnect, a leaver, the same results for everyone, then a clean rematch', async ({ browser }, info) => {
  const { all: [a, b, c], code } = await gather(browser, ['Ravi', 'Mia', 'Zoya']);
  await a.page.getByRole('button', { name: 'Bellshot Bay' }).click();
  await expect.poll(async () => (await b.room()).map).toBe('bellshot-bay');
  const help = (p: Client) => p.page.locator('.m-help');
  await begin([a, b, c], 24);

  // A late guest gets the controls, on the same map.
  const d = await Client.open(browser, 'Kabir');
  await d.join(code);
  await d.playing();
  await expect(help(d)).toBeVisible();
  expect((await d.room()).map).toBe('bellshot-bay');

  // Coming back brings the controls too, and the kart exactly as it was.
  const you = await b.you();
  await a.dev({ do: 'hp', member: you, hp: 46 });
  await arm(a, b, 'machineGun');
  await b.page.goto('about:blank');
  await b.page.waitForTimeout(4200);
  await b.goto(`/?room=${code}`);
  await b.playing();
  for (const p of [a, b, c, d]) {
    await expect.poll(async () => (await p.fighter(you))?.alive).toBe(true);
    expect(await p.fighter(you)).toMatchObject({ hp: 46, weapon: 'machineGun', ammo: 20, deaths: 0, protection: 0 });
  }
  await expect(help(b)).toBeVisible();
  // The help never takes the fire key.
  await b.page.bringToFront();
  await b.page.keyboard.down('Space');
  await expect.poll(async () => (await b.fighter()).ammo).toBeLessThan(20);
  await b.page.keyboard.up('Space');
  await b.page.screenshot({ path: info.outputPath('back.png') });

  const gone = await c.you();
  await c.page.bringToFront();
  await c.page.keyboard.press('Escape');
  await c.page.getByRole('button', { name: 'Leave match' }).click();
  for (const p of [a, b, d]) {
    await expect(p.page.locator('.s-table tbody tr')).toHaveCount(4, { timeout: 30_000 });
    await expect(p.page.locator(`.s-table tr.away[data-member="${gone}"]`)).toContainText('ZoyaLeft');
    expect((await p.room()).results).toEqual((await a.room()).results);
    await expect(help(p)).toBeHidden();
  }
  await a.page.screenshot({ path: info.outputPath('results.png') });

  await a.page.getByRole('button', { name: 'Rematch' }).click();
  await Promise.all([a, b, d].map((p) => p.playing(5)));
  for (const p of [a, b, d]) {
    const s = await p.state();
    expect(s.fighters).toHaveLength(3);
    for (const f of s.fighters) expect(f).toMatchObject({ kos: 0, deaths: 0, hp: 100, weapon: null, alive: true });
  }
  await finish([a, b, c, d], true);
});
