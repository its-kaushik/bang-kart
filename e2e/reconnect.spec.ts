import { expect, test } from '@playwright/test';
import { arm, begin, finish, gather } from './online';

test.setTimeout(75_000);

test('4.2 s away costs and gains nothing, and a leader who leaves stays in the results', async ({ browser }, info) => {
  const { all: [a, b, c], code } = await gather(browser, ['Ravi', 'Mia', 'Zoya']);
  await begin([a, b, c], 14);
  const you = await b.you();
  await a.dev({ do: 'hp', member: you, hp: 46 });
  await arm(a, b, 'machineGun');
  await expect.poll(async () => (await b.fighter()).hp).toBe(46);
  const { kart: { x, z } } = await b.fighter();

  await b.page.goto('about:blank');
  await b.page.waitForTimeout(4200);
  expect(await a.fighter(you)).toMatchObject({ away: true, hp: 46 });
  await b.goto(`/?room=${code}`);
  await b.playing();
  expect(await b.you()).toBe(you);
  for (const p of [a, b, c]) {
    await expect.poll(async () => (await p.fighter(you)).alive).toBe(true);
    const f = await p.fighter(you);
    expect(f).toMatchObject({ hp: 46, weapon: 'machineGun', ammo: 20, protection: 0, deaths: 0 });
    expect(Math.hypot(f.kart.x - x, f.kart.z - z)).toBeLessThan(0.5);
  }
  await b.page.screenshot({ path: info.outputPath('back.png') });

  // The host leaves for good. Their row stays, marked, on both remaining screens.
  const host = await a.you();
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'Leave match' }).click();
  for (const p of [b, c]) {
    await expect(p.page.locator('.s-table tbody tr')).toHaveCount(3, { timeout: 20_000 });
    await expect(p.page.locator(`.s-table tr.away[data-member="${host}"]`)).toContainText('RaviLeft');
    await expect(p.page.locator('.s-table tr.away')).toHaveCount(1);
  }
  expect((await b.room()).results).toEqual((await c.room()).results);
  await c.page.screenshot({ path: info.outputPath('results.png') });
  await finish([a, b, c], true);
});
