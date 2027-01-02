# Deploying Kart Arena

One Node process serves the built game and runs every multiplayer room. There is no database, no build step at run time and no second service.

## Production: Railway

The official address is <https://bang-kart-production-9c1ea696.up.railway.app/>. Railway watches `main` of `its-kaushik/bang-kart`, builds the `Dockerfile` and runs `node dist-server/main.js`. It sets `PORT` itself. Vercel is not used, because it cannot run the rooms.

- **A merge to `main` is a deploy.** It ends every running room, so look at `rooms` on `/healthz` first and do not merge during a playtest.
- **Client and server always go out together**, because one image holds both. A page left open from before is told to refresh when the network version (`PROTOCOL`, now 15) or the revision of its map (now 3 for both) has changed.
- **Only the files allowed by `.dockerignore` reach the build.** A test or source file that imports from a `phase-*` folder builds on a laptop and fails on Railway. That is what broke the Build 01 deploy on 24 December 2026.
- **To see what is live**: the deployment list on GitHub names the commit and its state, `gh api repos/its-kaushik/bang-kart/deployments`. The file names in the page's `<script>` and `<link>` change with their content, so they match a local build of the same commit.
- **To go back**: revert on `main`, or redeploy an earlier deployment in the Railway dashboard.

## Build and start

```sh
npm ci --include=dev
npm run build
npm start
```

`npm run build` type checks everything, writes the browser files to `dist/` and the server to `dist-server/main.js`. The server needs both folders, `node_modules` and `package.json`.

## Another host: Fly.io

`Dockerfile` and `fly.toml` are ready: one small machine in Singapore that never sleeps. Fly.io's region list had no Mumbai on 24 December 2026; `fly platform regions` shows the current one.

You need a Fly.io account and its command line tool, [flyctl](https://docs.fly.io/flyctl/). Docker is not needed on your computer, because Fly.io can build the image.

```sh
fly auth login
fly apps create your-game-name     # must be unique on Fly.io
```

Put the same name in `app = "..."` in `fly.toml`, then:

```sh
fly deploy --ha=false
fly scale count 1
```

Keep `--ha=false` on every deploy. Without it Fly.io can add a spare machine, and players sent to different machines cannot find each other's rooms. `fly scale show` should list one machine.

The game is then at `https://your-game-name.fly.dev`. Go through "Check a public deployment" below.

Cost, from Fly.io's price page on 24 December 2026: from $2.19 a month for this size, with prices varying by region, plus outgoing data ($0.04/GB in Asia Pacific, $0.12/GB in India). A full room for one hour sends about 0.5 GB.

The `Dockerfile` has nothing specific to Fly.io, so it also suits other hosts that run containers.

## Environment variables

| Name | Default | Use |
| --- | --- | --- |
| `PORT` | `4173` | Port to listen on. Most hosts set it for you |
| `HOST` | `0.0.0.0` | Address to listen on |
| `KART_BALANCE` | none | Only read by the dev server, to compare balance values. A build ignores it |
| `KART_DEV_TOOLS` | off | `1` allows test commands such as giving weapons and playing alone. **Never set it on a public server** |

There are no secrets to configure.

## What the host must provide

- Node 22.12 or newer, as a process that stays running. Serverless functions and static hosting will not work.
- WebSocket support, with an idle timeout of 60 seconds or more. The game sends traffic more often than that. If WebSockets are blocked it falls back to HTTP long polling, which plays worse.
- **Exactly one instance.** Rooms live in memory, so a second instance would not know about them. Turn autoscaling off, and turn off "sleep when idle" or accept that sleeping ends every room.
- HTTPS. The host's proxy usually provides it. The page connects back to the address it was loaded from, so `https` pages use secure WebSockets with no setting to change.
- A region close to the players. Distance matters more than server size.

Health check: `GET /healthz` returns 200 and JSON with the room and player counts, recent tick times and memory use.

Measured on a laptop with one room of eight players: about 0.05 ms per simulation tick (60 a second) and 70 MB of memory. Each player receives roughly 15 to 20 kB/s, so a full room uses about 1.2 Mbit/s.

A restart or a new deploy ends every running room. Players see that the connection was lost and can create a new room.

## Behind your own proxy

Forward the `Upgrade` and `Connection` headers. For nginx:

```nginx
location / {
  proxy_pass http://127.0.0.1:4173;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_read_timeout 120s;
}
```

## Check a public deployment

1. Open `https://your-address/healthz`. It should answer `"ok":true`.
2. Open the site, create a room and copy the invite link. It should start with your public address.
3. Open that link on a second device on another network, such as a phone on mobile data. Phones can join and watch, but driving needs a keyboard, so use a second computer to play.
4. Start a match and drive on both. The number at the top right is the delay in milliseconds: under 100 feels immediate, and 200 is still playable.
5. Turn one computer's network off for ten seconds. It should come back to the same seat and score.

## Try it with friends without hosting

Same Wi-Fi: `npm start` prints a `Same Wi-Fi` address. Windows may ask to allow Node through the firewall on private networks.

Elsewhere: run `cloudflared tunnel --url http://127.0.0.1:4173` beside `npm start` and share the link it prints. The link is public while both are running.
