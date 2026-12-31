import { expect, type Browser, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

/** The countdown ends on this tick. */
export const GO = 180;

/** Presses Space once the wait after a knockout is over. */
export async function comeBack(page: Page) {
  await expect(page.locator('#hud .down.ready')).toBeVisible({ timeout: 8000 });
  await page.bringToFront();
  await page.keyboard.press('Space');
  await expect(page.locator('#hud .down')).toBeHidden();
}

/** One real player: their own browser context, so their own storage, and a page that must stay free of errors. */
export class Client {
  problems: string[] = [];
  /** Losing the line on purpose makes the browser itself complain. */
  forgive = /WebSocket|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|ERR_NETWORK/;
  private constructor(readonly page: Page, readonly name: string) {
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') this.problems.push(m.text()); });
    page.on('pageerror', (e) => this.problems.push(e.message));
  }
  static async open(browser: Browser, name: string, viewport = { width: 1280, height: 720 }) {
    const context = await browser.newContext({ viewport });
    return new Client(await context.newPage(), name);
  }
  async goto(url: string) {
    await this.page.goto(url);
    await this.page.waitForFunction(() => 'kartDev' in window && kartDev.info().frame > 3);
  }
  async create(url = '/') {
    await this.goto(url);
    await this.page.getByRole('button', { name: 'Create room' }).click();
    await this.page.getByLabel('Your name').fill(this.name);
    await this.page.getByRole('button', { name: 'Create room' }).click();
    await expect(this.page.getByRole('heading', { name: 'Lobby' })).toBeVisible();
    return (await this.room()).code as string;
  }
  /** Through the invite link, as a friend would. */
  async join(code: string, origin = '') {
    await this.goto(`${origin}/?room=${code}`);
    await expect(this.page.getByLabel('Room code')).toHaveValue(code);
    await this.page.getByLabel('Your name').fill(this.name);
    await this.page.getByRole('button', { name: 'Join room' }).click();
    await this.page.waitForFunction(() => !!kartDev.online.room());
  }
  room = (): Promise<any> => this.page.evaluate(() => kartDev.online.room());
  state = (): Promise<any> => this.page.evaluate(() => kartDev.online.state());
  you = (): Promise<number> => this.page.evaluate(() => kartDev.online.you());
  heard = (): Promise<string[]> => this.page.evaluate(() => kartDev.online.heard().slice());
  dev = (command: object) => this.page.evaluate((c) => kartDev.online.dev(c), command);
  /** Holds these controls until told otherwise. */
  hold = (input: object | null) => this.page.evaluate((i) => kartDev.online.script(i && (() => i)), input);
  /** One press. Counted in steps actually taken, since a slow page may skip ticks, and a real key waits for one. */
  tap = () => this.page.evaluate(() => {
    let left = 4;
    kartDev.online.script(() => ({ fire: left-- > 0 }));
  });
  /** The same as comeBack, for a player whose controls are scripted. */
  async respawn() {
    await expect(this.page.locator('#hud .down.ready')).toBeVisible({ timeout: 8000 });
    await this.tap();
  }
  async playing(tick = GO) {
    await this.page.waitForFunction((t) => 'kartDev' in window && (kartDev.online.state()?.tick ?? 0) > t && kartDev.online.state().ready, tick, { timeout: 15_000 });
  }
  fighter = async (member?: number) => {
    const [state, room, you] = [await this.state(), await this.room(), member ?? await this.you()];
    return state.fighters.find((f: any) => f.id === room.members.find((m: any) => m.id === you)?.fighter);
  };
}

/** Everyone in one room, the first as host. */
export async function gather(browser: Browser, names: string[], origins: string[] = []) {
  const all: Client[] = [];
  for (const name of names) all.push(await Client.open(browser, name));
  const code = await all[0].create(origins[0] ? `${origins[0]}/` : '/');
  for (const [i, c] of all.slice(1).entries()) await c.join(code, origins[i + 1] ?? '');
  await expect.poll(async () => (await all[0].room()).members.length).toBe(names.length);
  return { all, code };
}

export async function begin(all: Client[], seconds = 120) {
  await all[0].dev({ do: 'seconds', seconds });
  await all[0].page.getByRole('button', { name: 'Start match' }).click();
  await Promise.all(all.map((c) => c.playing()));
}

/** Two karts nose to nose on the north straight. */
export async function faceOff(a: Client, b: Client, gap = 16) {
  await a.dev({ do: 'place', member: await a.you(), x: -22, z: 31, yaw: Math.PI / 2 });
  await a.dev({ do: 'place', member: await b.you(), x: -22 + gap, z: 31, yaw: -Math.PI / 2 });
  await expect.poll(async () => Math.abs((await b.fighter()).kart.x + 22 - gap)).toBeLessThan(0.5);
  await expect.poll(async () => Math.abs((await a.fighter()).kart.x + 22)).toBeLessThan(0.5);
}
export async function arm(host: Client, who: Client, weapon: string) {
  await host.dev({ do: 'equip', member: await who.you(), weapon });
  await expect.poll(async () => (await who.fighter()).weapon).toBe(weapon);
}

export async function finish(all: Client[], offline = false) {
  for (const c of all) {
    expect(c.problems.filter((p) => !offline || !c.forgive.test(p)), `${c.name}'s console`).toEqual([]);
    await c.page.context().close();
  }
}

/**
 * Watches one kart the way it is drawn, frame by frame. `jump` is the largest distance it moved in a frame
 * beyond what its speed explains, in metres.
 */
export const watch = (c: Client, fighter: number, ms: number): Promise<{ jump: number; frames: number; travelled: number; backwards: number }> =>
  c.page.evaluate(([id, time]) => new Promise((done) => {
    let last: { x: number; z: number; t: number } | null = null;
    let [jump, frames, travelled, backwards] = [0, 0, 0, 0];
    const from = performance.now();
    const look = () => {
      const s = kartDev.online.state();
      const at = s.shown[id];
      const { vx, vz } = s.fighters.find((f: any) => f.id === id).kart;
      const t = performance.now();
      if (last) {
        const [dx, dz, dt] = [at.x - last.x, at.z - last.z, (t - last.t) / 1000];
        const moved = Math.hypot(dx, dz);
        jump = Math.max(jump, moved - Math.hypot(vx, vz) * dt);
        if (dx * vx + dz * vz < -0.05 * Math.hypot(vx, vz)) backwards++;
        travelled += moved;
      }
      last = { ...at, t };
      frames++;
      if (t - from < time) requestAnimationFrame(look);
      else done({ jump, frames, travelled, backwards });
    };
    requestAnimationFrame(look);
  }), [fighter, ms] as const);
