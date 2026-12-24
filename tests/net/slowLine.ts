import { createServer as tcp, connect, type AddressInfo, type Socket as Tcp } from 'node:net';

/**
 * A slow line between client and server. Loss is modelled the way TCP shows it: the data still arrives,
 * but everything behind the lost piece waits for a resend.
 */
export async function slowLine(target: number, oneWay: number, jitter = 0, loss = 0) {
  const all = new Set<Tcp>();
  const server = tcp({ allowHalfOpen: true }, (a) => {
    const b = connect({ port: target, host: '127.0.0.1', allowHalfOpen: true });
    for (const s of [a, b]) {
      s.setNoDelay(true);
      all.add(s);
      s.on('error', () => undefined);
      s.on('close', () => all.delete(s));
    }
    const pipe = (from: Tcp, to: Tcp) => {
      // One queue, strictly in order. A goodbye waits its turn too.
      const queue: { at: number; data: Buffer | string | null }[] = [];
      let timer: NodeJS.Timeout | null = null;
      const drain = () => {
        timer = null;
        while (queue.length && queue[0].at <= performance.now()) {
          const { data } = queue.shift()!;
          if (!to.writable) continue;
          if (data) to.write(data);
          else to.end();
        }
        if (queue.length) timer = setTimeout(drain, Math.max(1, queue[0].at - performance.now()));
      };
      const add = (data: Buffer | string | null) => {
        const delay = oneWay + Math.random() * jitter + (data && Math.random() < loss ? 200 + oneWay : 0);
        queue.push({ at: Math.max(queue.at(-1)?.at ?? 0, performance.now() + delay), data });
        timer ??= setTimeout(drain, delay);
      };
      from.on('data', (d) => add(d));
      from.on('end', () => add(null));
      from.on('error', () => add(null));
    };
    pipe(a, b);
    pipe(b, a);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return {
    port: (server.address() as AddressInfo).port,
    stop: () => { for (const s of all) s.destroy(); server.close(); },
  };
}
