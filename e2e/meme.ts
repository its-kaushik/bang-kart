import { mkdir, writeFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const kartDev: any;

/** Notes every sound, and everything the chappal and parcel HUD said. */
export const listen = (page: Page) => page.evaluate(() => {
  const w = window as any, { audio } = kartDev, { effect, voice } = audio;
  w.heard = []; w.said = [];
  audio.effect = function (key: string, ...rest: any[]) { w.heard.push(key); return effect.call(this, key, ...rest); };
  audio.voice = function (cue: any, ...rest: any[]) { w.heard.push(`voice ${cue.key}`); return voice.call(this, cue, ...rest); };
  const look = () => {
    for (const s of ['.note.on b', '.catch:not([hidden]) b', '.return:not([hidden])']) for (const e of document.querySelectorAll(`#hud .meme ${s}`)) {
      const text = e.textContent!.trim() || 'arrow';
      if (w.said.at(-1) !== text) w.said.push(text);
    }
    requestAnimationFrame(look);
  };
  look();
});
export const told = (page: Page): Promise<{ heard: string[]; said: string[] }> => page.evaluate(() => ({ heard: (window as any).heard, said: (window as any).said }));
export const count = (list: string[], what: string) => list.filter((s) => s === what).length;

/** Films a page into a folder of pictures, with a list that ffmpeg's concat reads. Call the result to stop. */
export async function film(page: Page, dir: string) {
  await mkdir(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const shots: { file: string; at: number }[] = [], writing: Promise<void>[] = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${String(shots.length).padStart(5, '0')}.jpg`;
    shots.push({ file, at: metadata.timestamp! });
    writing.push(writeFile(`${dir}/${file}`, Buffer.from(data, 'base64')));
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 2 });
  return async () => {
    await cdp.send('Page.stopScreencast');
    await Promise.all(writing);
    await writeFile(`${dir}/list.txt`, shots.map(({ file, at }, i) => `file '${file}'\nduration ${((shots[i + 1]?.at ?? at + .1) - at).toFixed(4)}`).join('\n'));
    await writeFile(`${dir}/start.txt`, String(shots[0]?.at ?? 0));
  };
}
