# Deploying Aster

Two halves, deployed separately, because they need different things:

| Half | Host | Why there |
|---|---|---|
| Next.js app | Vercel | Static/SSR, no binaries, no long jobs |
| Express API | RackNerd VPS (Ubuntu 24.04, Docker) | Needs yt-dlp, ffmpeg, a writable cache, and runs that take minutes |

The API cannot go to Vercel: a description run is minutes long and shells out to
two binaries, neither of which a serverless function has.

## What is live

| Piece | Value |
|---|---|
| Frontend | https://aster-coral.vercel.app |
| API | https://216-45-53-62.sslip.io |
| Server | RackNerd KVM, 4 cores, 3.8 GB RAM |
| Container | `aster-api` from image `aster-api:latest`, host network, port 8080 |
| TLS | Caddy, automatic HTTPS on the `sslip.io` hostname |
| Rollback | Render, `https://aster-nvtc.onrender.com` (ready lessons only) |

Earlier hosts, Azure App Service and then Render, are retired: the Azure for
Students subscription lapsed, and Render could not fetch new videos at all.

## Egress: a residential exit, with a fallback

YouTube's bot-check keys on the **IP**, not the session. Every datacenter
address tried so far (Azure, Render, and RackNerd itself) gets "Sign in to
confirm you're not a bot" on every video, however many cookies are supplied. A
residential exit is the only reliable fix.

The API sends every yt-dlp call to `YTDLP_PROXY=socks5h://127.0.0.1:1080`. Behind
that one address:

```
yt-dlp ──► 127.0.0.1:1080  HAProxy, health-checked failover
              ├─► 127.0.0.1:1081  phone    (primary)
              └─► 127.0.0.1:1082  laptop   (backup)
```

- **Phone (primary).** An Android phone runs an SSH server
  ([HomeDroid](https://github.com/sudiptacmd/homedroid)) and joins the VPS on a
  Tailscale network. The `phone-proxy` systemd unit runs
  `autossh -D 127.0.0.1:1081` to it, so traffic leaves through the phone's home
  connection.
- **Laptop (backup).** The laptop dials *out* to the VPS with a reverse dynamic
  forward, `ssh -R 127.0.0.1:1082`, as a dedicated `laptoptunnel` user whose key
  is restricted to that one listener and has no shell. Nothing listens on the
  laptop. A small PowerShell loop reconnects it after sleep or a network drop,
  started from the Windows Startup folder.
- **HAProxy** checks each tunnel every 15 s by fetching a `generate_204` page
  *through* it, and routes to the phone while it answers, otherwise the laptop.
  When the phone comes back it takes over again within about 40 s.

Three details that each cost a debugging session:

- **`socks5h`, not `socks5`.** With `socks5` the VPS resolves YouTube's hostname
  itself and then connects from a home IP in another country, an inconsistency
  that triggers intermittent bot checks. `socks5h` resolves on the exit side, as
  a home browser would.
- **Dead laptop sessions must be dropped quickly.** The VPS sshd sets
  `ClientAliveInterval 15` for `laptoptunnel`, otherwise a sleeping laptop holds
  port 1082 for hours and blocks its own reconnect.
- **The exit is one IP, so it can be rate-limited.** Heavy testing can earn an
  HTTP 429 on caption downloads. It clears on its own; normal use stays well
  under it. Phone and laptop on the same home network share the IP, so the
  fallback covers the phone being off, not a rate limit.

## Redeploying the API

The image is built on the VPS from a copy of the source:

```bash
tar --exclude='.cache/tmp' --exclude='server/node_modules' -czf - \
    Dockerfile .dockerignore package.json package-lock.json server NetworkPdf.pdf .cache \
  | ssh aster-vps 'rm -rf /opt/aster/src && mkdir -p /opt/aster/src && tar -xzf - -C /opt/aster/src'

ssh aster-vps 'cd /opt/aster/src && docker build -t aster-api:latest . \
  && docker rm -f aster-api \
  && docker run -d --name aster-api --restart unless-stopped --network host \
       --env-file /opt/aster/aster.env -v /opt/aster/cache:/app/.cache aster-api:latest'
```

The Dockerfile installs only the server workspace (`npm ci --workspace server`,
saving 730 MB of Next/React the API never runs) and copies two static ffmpeg
binaries instead of Debian's ffmpeg package (saving a further 270 MB of X11 and
codec libraries). yt-dlp is taken from the latest release at build time.

Between rebuilds, yt-dlp keeps itself current: YouTube changes break old
releases within days, so the `ytdlp-update.timer` systemd timer runs
`docker exec aster-api yt-dlp --update-to nightly` twice a day (00:00 and
12:00 UTC). Nightly is where YouTube fixes land first. To update by hand:
`systemctl start ytdlp-update.service`.

## Redeploying the frontend

```bash
vercel deploy --prod
```

Environment variables live in the Vercel project, not in the repo:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_BASE` | `https://216-45-53-62.sslip.io` |
| `NEXT_PUBLIC_SITE_URL` | `https://aster-coral.vercel.app` |

Both are build-time (`NEXT_PUBLIC_`), so changing either needs a redeploy, not
just a restart. Set them from a POSIX shell (`printf '%s' VALUE | vercel env add …`):
piping from Windows PowerShell stores a byte-order mark and a trailing CRLF in
the value.

## The cache, and why the first visitor is not kept waiting

The cache lives on the host at `/opt/aster/cache`, mounted into the container as
`/app/.cache`, so it survives rebuilds and restarts.

A fresh cache starts empty, which would leave the first visitor waiting minutes
for a lesson the image already contains. So the described lessons are baked into
the image at `/app/seed-cache` and `server/src/lib/seed.js` copies them across on
boot, but **only when the live cache holds no timelines yet**, so lessons
processed by a learner later are never overwritten. Six lessons ship this way.

## Configuration on the server

Settings live in `/opt/aster/aster.env` (mode 600), mirroring `.env` minus
anything the API does not read. Edit it, then recreate the container with the
`docker run` line above; `docker restart` does not reread an env file.

`CORS_ORIGIN` is the one that breaks the frontend if it drifts: it is a
comma-separated allowlist and must contain the Vercel origin exactly. It is
currently both `https://aster-coral.vercel.app` and the longer
`aster-oitijya-islam-auvros-projects-ffacafa9.vercel.app` alias. Preview
deployments get generated hostnames that are **not** in that list and will fail
CORS against production; add one explicitly if a preview needs to reach the API.

The firewall (`ufw`) admits only SSH, 80 and 443; port 8080 is reachable only
through Caddy. SSH accepts keys only.
