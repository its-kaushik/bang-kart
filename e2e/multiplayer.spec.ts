import { expect, test } from '@playwright/test';
import { arm, begin, Client, comeBack, faceOff, finish, gather, watch } from './online';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

test.setTimeout(75_000);

test('create a room, invite by link, join by code, and get a clear answer when joining fails', async ({ browser }) => {
  const { all: [a, b], code } = await gather(browser, ['Ravi', 'Mia']);
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  expect(a.page.url()).toContain(`/?room=${code}`);
  await a.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const [button, text] of [['Copy code', code], ['Copy invite link', a.page.url()]]) {
    await a.page.getByRole('button', { name: button }).click();
    await expect(a.page.getByRole('button', { name: 'Copied!' })).toBeVisible();
    expect(await a.page.evaluate(() => navigator.clipboard.readText())).toBe(text);
    await expect(a.page.getByRole('button', { name: button })).toBeVisible();
  }
  for (const c of [a, b]) {
    await expect(c.page.getByText('2 / 8 players')).toBeVisible();
    await expect(c.page.locator('.s-members li')).toContainText(['Ravi', 'Mia']);
    await expect(c.page.locator('.s-members li').first().locator('.s-crown')).toBeVisible();
  }
  await expect(b.page.getByText('Waiting for Ravi to start')).toBeVisible();
  await expect(b.page.getByRole('button', { name: 'Start match' })).toHaveCount(0);

  const c = await Client.open(browser, 'Mia');
  await c.goto('/');
  await c.page.getByRole('button', { name: 'Join room' }).click();
  const join = async (text: string) => {
    await c.page.getByLabel('Room code').fill(text);
    await c.page.getByRole('button', { name: 'Join room' }).click();
  };
  await c.page.getByLabel('Your name').fill('M');
  await join(code);
  await expect(c.page.getByRole('alert')).toContainText('2 to 16');
  await c.page.getByLabel('Your name').fill('Mia');
  await join('AB');
  await expect(c.page.getByRole('alert')).toContainText('6 letters');
  await join('XXXXXX');
  await expect(c.page.getByRole('alert')).toContainText('No room has that code');
  // Typed carelessly, it still works. A second Mia gets a number.
  await join(`${code.slice(0, 3).toLowerCase()} ${code.slice(3).toLowerCase()}`);
  await expect(a.page.locator('.s-members li')).toHaveCount(3);
  await expect(a.page.locator('.s-members li b > span').nth(2)).toHaveText('Mia 2');

  await a.page.getByRole('button', { name: 'Remove Mia 2' }).click();
  await expect(c.page.getByRole('alert')).toContainText('removed you');
  await finish([a, b, c]);
});

test('says so when the server cannot be reached, and practice does not need it', async ({ browser }) => {
  const c = await Client.open(browser, 'Ravi');
  await c.goto('/');
  await c.page.context().setOffline(true);
  await c.page.getByRole('button', { name: 'Create room' }).click();
  await c.page.getByLabel('Your name').fill('Ravi');
  await c.page.getByRole('button', { name: 'Create room' }).click();
  await expect(c.page.getByRole('alert')).toContainText('server is not answering', { timeout: 10_000 });
  await c.page.getByRole('button', { name: 'Back' }).click();
  await c.page.getByRole('button', { name: 'Practice' }).click();
  await c.page.keyboard.down('w');
  await expect.poll(() => c.page.evaluate(() => kartDev.state().speed)).toBeGreaterThan(10);
  await c.page.keyboard.up('w');
  // And back again, with the volume controls where they belong each time.
  await c.page.keyboard.press('Escape');
  await expect(c.page.locator('#menu #menu-sound')).toBeVisible();
  await c.page.getByRole('button', { name: 'Main menu' }).click();
  await c.page.getByRole('button', { name: 'Settings' }).click();
  await expect(c.page.locator('.s-panel #menu-sound')).toBeVisible();
  await c.page.keyboard.press('Escape');
  await c.page.getByRole('button', { name: 'Practice' }).click();
  await c.page.keyboard.press('Escape');
  await expect(c.page.locator('#menu #menu-sound')).toBeVisible();
  await finish([c], true);
});

test('a look picked in the garage shows in the lobby and in the match for everyone', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await b.page.getByRole('button', { name: 'Change look' }).click();
  await b.page.locator('[data-body=bunker]').click();
  await b.page.getByRole('tab', { name: 'Driver' }).click();
  await b.page.getByRole('button', { name: 'Frog', exact: true }).click();
  await b.page.getByRole('tab', { name: 'Style' }).click();
  await b.page.getByRole('button', { name: 'Duck Pilot', exact: true }).click();
  await b.page.getByRole('tab', { name: 'Wheels' }).click();
  await b.page.getByRole('button', { name: 'Donut Drift', exact: true }).click();
  await b.page.getByRole('tab', { name: 'Paint' }).click();
  await b.page.getByRole('button', { name: 'Galaxy', exact: true }).click();
  await b.page.getByRole('button', { name: 'Primary colour: Teal' }).click();
  await b.page.getByRole('button', { name: 'Use this look' }).click();
  await expect(a.page.locator('.s-members li').nth(1)).toContainText('Frog in Bunker');
  const look = (await a.room()).members[1].look;
  expect(look).toMatchObject({ body: 'bunker', driver: 'frog', headgear: 'duck-pilot', wheels: 'donut-drift', paint: 'galaxy', primary: 'teal', secondary: 'factory' });
  for (const c of [a, b]) expect((await c.page.evaluate(() => kartDev.online.looks()))).toContainEqual(expect.objectContaining(look));
  // Opening the garage must not hold anybody up: the match pulls them out of it.
  await b.page.getByRole('button', { name: 'Change look' }).click();
  await begin([a, b]);
  await expect(b.page.locator('#garage')).toBeHidden();
  const { fighter } = (await a.room()).members[1];
  for (const c of [a, b]) expect((await c.state()).looks[fighter]).toMatchObject(look);
  // Looks are only looks.
  const [mine, theirs] = [await a.fighter(), await a.fighter(await b.you())];
  expect(theirs.hp).toBe(mine.hp);
  await finish([a, b]);
});

test('both drive at once, agree on where everyone is, and bump each other', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  await a.dev({ do: 'place', member: await a.you(), x: -40, z: 34, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: 40, z: -34, yaw: -Math.PI / 2 });
  await expect.poll(async () => (await b.fighter()).kart.x).toBeGreaterThan(39);
  const idB = (await b.fighter()).id;
  await a.page.bringToFront();
  // Drawn there on the other screen too, or being placed would count as a jump.
  await expect.poll(async () => { const at = (await a.state()).shown[idB]; return Math.hypot(at.x - 40, at.z + 34); }).toBeLessThan(0.5);
  await a.page.keyboard.down('w');
  await b.hold({ throttle: true });
  const seen = await watch(a, idB, 1800);
  await a.page.keyboard.up('w');
  await b.hold(null);
  console.log('localhost, remote kart as drawn:', JSON.stringify(seen));
  expect(seen.travelled).toBeGreaterThan(15);
  expect(seen.jump).toBeLessThan(0.6);
  expect((await a.fighter()).kart.x).toBeGreaterThan(-25);
  // Both screens settle on the same places.
  await expect.poll(async () => {
    const [sa, sb] = [await a.state(), await b.state()];
    return Math.max(...sa.fighters.map((f: any) => { const o = sb.fighters.find((g: any) => g.id === f.id); return Math.hypot(f.kart.x - o.kart.x, f.kart.z - o.kart.z); }));
  }, { timeout: 8000 }).toBeLessThan(0.05);

  await faceOff(a, b, 12);
  await a.hold({ throttle: true });
  await expect.poll(async () => (await b.fighter()).kart.x, { timeout: 6000 }).toBeGreaterThan(-9);
  await a.hold(null);
  await expect.poll(async () => {
    const [sa, sb] = [await a.fighter(), await b.fighter()];
    return Math.hypot(sa.kart.x - sb.kart.x, sa.kart.z - sb.kart.z);
  }).toBeGreaterThan(2);
  await finish([a, b]);
});

test('a rocket knockout scores once, on both screens, and the target comes back', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  await faceOff(a, b);
  await arm(a, a, 'rocket');
  await a.page.bringToFront();
  await a.page.keyboard.press('Space');
  for (const c of [a, b]) await expect(c.page.locator('#match .m-feed li')).toHaveCount(1);
  await expect(a.page.locator('#match .m-feed li')).toContainText('Ravi');
  await expect(a.page.locator('#match .m-feed li')).toContainText('Mia');
  await expect(a.page.locator('#match .m-score')).toContainText('1');
  await comeBack(b.page);
  await expect.poll(async () => (await b.fighter()).alive, { timeout: 6000 }).toBe(true);
  for (const c of [a, b]) {
    expect(await c.fighter(await a.you())).toMatchObject({ kos: 1, deaths: 0, hp: 100 });
    expect(await c.fighter(await b.you())).toMatchObject({ kos: 0, deaths: 1, hp: 100 });
  }
  // Everyone's knockouts are always on screen.
  for (const c of [a, b]) await expect(c.page.locator('#match .m-standings li')).toHaveText(['1Ravi1', '2Mia0']);
  // Scoreboard on Tab, for as long as it is held.
  await b.page.bringToFront();
  await b.page.keyboard.down('Tab');
  await expect(b.page.locator('#match .m-board')).toBeVisible();
  await expect(b.page.locator('#match .m-board tbody tr')).toContainText(['Ravi', 'Mia']);
  await expect(b.page.locator('#match .m-board tr.you')).toContainText('Mia');
  await b.page.keyboard.up('Tab');
  await expect(b.page.locator('#match .m-board')).toBeHidden();
  await finish([a, b]);
});

test('bat, horn, flames and shield act the same for both, and each line plays once', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b], 300);
  // Gully Cricket sends a rocket back, and the batter gets the credit.
  await faceOff(a, b, 26);
  await arm(a, b, 'bat');
  await arm(a, a, 'rocket');
  await b.page.evaluate(() => kartDev.online.script(() => {
    const { me, projectiles } = kartDev.online.state();
    return { fire: projectiles.some((p: any) => p.owner !== me.id && Math.hypot(p.x - me.kart.x, p.z - me.kart.z) < 8) };
  }));
  await a.tap();
  await expect.poll(async () => (await a.fighter(await b.you())).kos).toBe(1);
  expect((await b.fighter()).kos).toBe(1);
  await a.respawn();
  await expect.poll(async () => (await a.fighter()).alive, { timeout: 6000 }).toBe(true);
  await b.hold({});

  // The horn moves a real opponent without hurting them.
  await faceOff(a, b, 8);
  await arm(a, a, 'horn');
  await a.tap();
  for (const c of [a, b]) await expect.poll(async () => (await c.fighter(await b.you())).kart.x).toBeGreaterThan(-12.5);
  expect((await b.fighter()).hp).toBe(100);

  // Flames, seen and felt, then stopped by a shield.
  await faceOff(a, b, 6);
  await arm(a, a, 'flamethrower');
  await a.hold({ fire: true });
  await b.page.waitForFunction((id) => kartDev.online.state().fighters.find((f: any) => f.id === id).flameOn, (await a.fighter()).id);
  await expect.poll(async () => (await b.fighter()).hp).toBeLessThan(80);
  await a.hold({});
  await expect.poll(async () => (await b.fighter()).burn, { timeout: 6000 }).toBe(0);
  await arm(a, b, 'shield');
  await b.tap();
  await expect.poll(async () => (await a.fighter(await b.you())).shield).toBeGreaterThan(0);
  const { hp } = await b.fighter();
  await a.hold({ fire: true });
  await a.page.waitForTimeout(500);
  await a.hold({});
  expect((await b.fighter()).hp).toBe(hp);

  // Every start has its stop, and no line was heard twice for one use.
  await a.page.waitForTimeout(400);
  for (const [c, own] of [[a, ['horn']], [b, ['bat']]] as const) {
    const heard = await c.heard();
    const voices = heard.filter((x) => x.startsWith('voice:'));
    console.log(c.name, 'heard', JSON.stringify(voices));
    expect(voices.filter((v) => v.endsWith(':me')).length).toBeGreaterThanOrEqual(own.length);
    for (const v of voices.filter((x) => !x.includes('flame'))) expect(voices.filter((x) => x === v), v).toHaveLength(1);
    const loops = heard.filter((x) => x.startsWith('loop:'));
    expect(loops.filter((x) => x.includes(':start:')).length).toBe(loops.filter((x) => x.includes(':stop:')).length);
  }
  await finish([a, b]);
});

test('two karts at one crate: one gets it, and it is gone for both', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  const { x, z, id } = (await a.state()).pickups[0];
  await a.dev({ do: 'place', member: await a.you(), x: x - 6, z, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: x + 6, z, yaw: -Math.PI / 2 });
  await expect.poll(async () => Math.abs((await b.fighter()).kart.x - x - 6)).toBeLessThan(0.3);
  await Promise.all([a.hold({ throttle: true }), b.hold({ throttle: true })]);
  await expect.poll(async () => (await a.state()).fighters.filter((f: any) => f.weapon).length).toBe(1);
  await Promise.all([a.hold({}), b.hold({})]);
  for (const c of [a, b]) {
    const s = await c.state();
    expect(s.fighters.filter((f: any) => f.weapon)).toHaveLength(1);
    expect(s.pickups.find((p: any) => p.id === id).wait).toBeGreaterThan(0);
  }
  await finish([a, b]);
});

test('two rooms run side by side without touching', async ({ browser }) => {
  const [one, two] = await Promise.all([gather(browser, ['Ravi', 'Mia']), gather(browser, ['Zoya', 'Kabir'])]);
  expect(one.code).not.toBe(two.code);
  await begin(one.all);
  await expect(two.all[0].page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
  await begin(two.all);
  const [a, b] = one.all;
  await faceOff(a, b);
  await arm(a, a, 'rocket');
  await a.tap();
  await expect.poll(async () => (await b.fighter()).deaths).toBe(1);
  for (const c of two.all) {
    const s = await c.state();
    expect(s.fighters.map((f: any) => f.name).sort()).toEqual(['Kabir', 'Zoya']);
    expect(s.fighters.every((f: any) => f.hp === 100 && !f.deaths && !f.kos)).toBe(true);
    await expect(c.page.locator('#match .m-feed li')).toHaveCount(0);
  }
  await finish([...one.all, ...two.all]);
});

test('a drop or a refresh gives back the same seat and score, and the host role moves on', async ({ browser }) => {
  const { all: [a, b, c] } = await gather(browser, ['Ravi', 'Mia', 'Zoya']);
  await begin([a, b, c], 300);
  await faceOff(a, b);
  await arm(a, b, 'rocket');
  await b.tap();
  await expect.poll(async () => (await b.fighter()).kos).toBe(1);
  const before = await b.you();

  // The line drops and comes back by itself.
  await b.page.evaluate(() => kartDev.online.cut());
  await expect(b.page.locator('.s-banner')).toContainText('Connection lost');
  await expect(b.page.locator('.s-banner')).toBeHidden({ timeout: 8000 });
  expect(await b.you()).toBe(before);
  // A refresh in the middle of the match.
  await b.page.reload();
  await b.playing();
  expect(await b.you()).toBe(before);
  expect((await b.fighter()).kos).toBe(1);
  const t = (await b.state()).tick;
  await b.page.waitForTimeout(500);
  expect((await b.state()).tick).toBeGreaterThan(t + 15);
  expect((await a.room()).members).toHaveLength(3);
  expect((await a.state()).fighters).toHaveLength(3);

  // The rocket victim comes back, which gives them a new position.
  await a.respawn();
  await expect.poll(async () => (await a.fighter()).alive).toBe(true);
  // Move within earshot so a missing cleanup cannot pass just because the host is distant.
  await faceOff(a, c, 8);
  const owner = (await a.fighter()).id;
  const hearingHost = () => c.page.evaluate((id) =>
    kartDev.audio.stats().streams.some((stream: string) => stream.startsWith(`kart${id}.`)), owner);
  await expect.poll(hearingHost).toBe(true);

  // The host leaves through the menu, and the match goes on without them.
  await a.page.keyboard.press('Escape');
  await expect(a.page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
  await a.page.getByRole('button', { name: 'Leave match' }).click();
  await expect(a.page.getByRole('button', { name: 'Create room' })).toBeVisible();
  await expect(b.page.locator('.s-toast')).toContainText('Mia is the host now');
  // The room notice and next simulation snapshot travel separately.
  await expect.poll(async () => (await c.room()).host).toBe(before);
  await expect.poll(async () => (await c.state()).fighters).toHaveLength(2);
  await expect.poll(hearingHost).toBe(false);
  // Alone, there is no match to play.
  await c.page.keyboard.press('Escape');
  await c.page.getByRole('button', { name: 'Leave match' }).click();
  await expect(b.page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
  await expect(b.page.locator('.s-toast')).toContainText('Everyone else left');
  await finish([a, b, c], true);
});

test('a whole match: countdown, timer, winner, clean rematch, back to the lobby', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await a.dev({ do: 'seconds', seconds: 9 });
  await a.page.getByRole('button', { name: 'Start match' }).click();
  // Nobody moves before the countdown is over.
  await a.hold({ throttle: true });
  await a.playing(60);
  await expect(a.page.locator('#match .m-count')).toHaveText(/[123]/);
  const early = await a.fighter();
  expect(Math.hypot(early.kart.vx, early.kart.vz)).toBe(0);
  await Promise.all([a.playing(), b.playing()]);
  await a.hold({});
  await faceOff(a, b);
  await arm(a, a, 'rocket');
  await a.tap();
  await expect.poll(async () => (await b.fighter()).deaths).toBe(1);
  await expect(b.page.locator('#match .m-clock.late')).toBeVisible();

  await expect(a.page.getByRole('heading', { name: 'You win!' })).toBeVisible({ timeout: 14_000 });
  await expect(b.page.getByRole('heading', { name: 'Ravi wins' })).toBeVisible();
  for (const c of [a, b]) {
    await expect(c.page.locator('.s-table tbody tr')).toContainText(['Ravi', 'Mia']);
    expect(await c.page.evaluate(() => kartDev.online.looks())).toHaveLength(1);
  }
  await expect(b.page.locator('.s-table tr.you')).toContainText('Mia');
  await a.page.getByRole('button', { name: 'Rematch' }).click();
  await Promise.all([a.playing(5), b.playing(5)]);
  for (const c of [a, b]) {
    const s = await c.state();
    expect(s.tick).toBeLessThan(180);
    for (const f of s.fighters) expect(f).toMatchObject({ kos: 0, deaths: 0, hp: 100, weapon: null, alive: true });
    expect([s.projectiles, s.mines, s.fires]).toEqual([[], [], []]);
    await expect(c.page.locator('#match .m-feed li')).toHaveCount(0);
  }
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'All to lobby' }).click();
  for (const c of [a, b]) await expect(c.page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
  await finish([a, b]);
});

test('the pause menu stops your kart, not the match, and nothing stays held', async ({ browser }) => {
  const { all: [a, b] } = await gather(browser, ['Ravi', 'Mia']);
  await begin([a, b]);
  await a.dev({ do: 'place', member: await a.you(), x: -40, z: 34, yaw: Math.PI / 2 });
  await a.page.bringToFront();
  await a.page.keyboard.down('w');
  await expect.poll(async () => (await a.fighter()).kart.vx).toBeGreaterThan(8);
  const audio = () => a.page.evaluate(() => kartDev.audio.stats());
  await expect.poll(async () => (await audio()).streams.length).toBeGreaterThan(0);
  await a.page.keyboard.press('Escape');
  await expect.poll(audio).toMatchObject({ streams: [], loops: 0 });
  const { tick } = await a.state();
  await expect.poll(async () => { const { vx, vz } = (await b.fighter(await a.you())).kart; return Math.hypot(vx, vz); }, { timeout: 8000 }).toBeLessThan(0.5);
  expect((await a.state()).tick).toBeGreaterThan(tick + 30);
  await a.page.getByRole('button', { name: 'Settings' }).click();
  await expect(a.page.locator('.s-panel #menu-sound')).toBeVisible();
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'Resume' }).click();
  await a.page.keyboard.up('w');
  await a.page.keyboard.down('w');
  await expect.poll(async () => { const { vx, vz } = (await a.fighter()).kart; return Math.hypot(vx, vz); }).toBeGreaterThan(5);
  await expect.poll(async () => (await audio()).streams.length).toBeGreaterThan(0);
  // Practice keys do nothing here.
  await a.page.keyboard.press('5');
  await a.page.keyboard.press('r');
  await a.page.waitForTimeout(200);
  expect((await b.fighter(await a.you())).weapon).toBeNull();
  await a.page.keyboard.up('w');
  await finish([a, b]);
});
