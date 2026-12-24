import type { Connection } from './connection';
import type { Predictor } from './predictor';
import { h } from '../screens/dom';

/** F9 in development, or `?netstats` anywhere. Averages over the last second. */
export class NetStats {
  open = false;
  text = '';
  private box = h('pre', { id: 'net-stats', hidden: true });
  private since = 0;
  private frames = 0;
  private last = { in: 0, out: 0, snapshots: 0, corrections: 0, tick: 0 };

  constructor(private connection: Connection, private predictor: Predictor) {
    document.body.append(this.box);
  }

  toggle() {
    this.open = !this.open;
    this.box.hidden = !this.open;
    // Rates are for the last second, so forget whatever came before.
    this.last = this.totals();
    this.since = this.frames = 0;
    this.box.textContent = 'measuring…';
  }

  private totals() {
    const { traffic } = this.connection;
    const { stats, serverTick } = this.predictor;
    return { in: traffic.in, out: traffic.out, snapshots: traffic.snapshots, corrections: stats.corrections, tick: serverTick };
  }

  frame(elapsed: number) {
    this.since += elapsed;
    this.frames++;
    if (this.since < 1000) return;
    const { room, ping } = this.connection;
    const { stats } = this.predictor;
    const s = this.since / 1000;
    const now = this.totals();
    const per = (k: keyof typeof now, digits = 0) => (Math.max(0, now[k] - this.last[k]) / s).toFixed(digits);
    this.text = [
      `fps          ${(this.frames / s).toFixed(0)}`, `ping         ${ping} ms`, `server tick  ${per('tick')} Hz`, `snapshots    ${per('snapshots')} Hz`,
      `received     ${(Number(per('in')) / 1024).toFixed(1)} kB/s  (${(now.in / 1024).toFixed(0)} kB)`, `sent         ${(Number(per('out')) / 1024).toFixed(1)} kB/s  (${(now.out / 1024).toFixed(0)} kB)`,
      `players      ${room?.members.filter((m) => m.connected).length ?? 0}`, `corrections  ${stats.corrections}  (${per('corrections', 1)}/s, largest ${stats.largest.toFixed(2)} m)`,
      `ahead by     ${stats.lead} ticks, ${stats.missed} late, ${stats.resyncs} resyncs`,
    ].join('\n');
    this.box.textContent = this.text;
    this.last = now;
    this.since = this.frames = 0;
  }
}
