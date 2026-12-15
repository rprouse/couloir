# Deploying Couloir

Couloir runs as one Docker container. It serves the web app and its API on a single port and keeps everything it stores under one directory:

```
/data
├── couloir.db            the library: SQLite (WAL mode; -wal/-shm files beside it are normal)
├── auth.db               accounts and sessions (SQLite, WAL mode)
├── auth-secret           the key that signs sessions, generated on first start
├── photos/{id}.jpg       full-size photos
├── photos/{id}_thumb.jpg thumbnails
└── backups/              daily snapshots: couloir-YYYYMMDD.db and auth-YYYYMMDD.db
```

Everything except the sign-in page needs an account. There's no sign-up page: you make accounts on the server with the command line ([Accounts](#accounts)).

## Image

Every push to `main` runs the tests and publishes `ghcr.io/rprouse/couloir:latest` and `:sha-<short commit>` (`.github/workflows/docker.yml`).

GitHub makes a new container package **private**. Either:

- make it public: GitHub → your profile → Packages → `couloir` → Package settings → Change visibility, or
- log Unraid in to GHCR: create a personal access token (classic) with `read:packages`, then run `docker login ghcr.io -u rprouse` on the Unraid terminal and paste the token as the password.

To build locally instead: `docker build -t couloir:local .`

## Install on Unraid

1. Copy `deploy/unraid/couloir.xml` to `/boot/config/plugins/dockerMan/templates-user/my-couloir.xml` on the flash drive.
2. Docker tab → **Add Container** → Template: **couloir**.
3. Check the settings:
   - **Web UI port** `8080`
   - **Data** `/mnt/user/appdata/couloir`
   - **Maptiler API key** (optional). Signed-in browsers that haven't entered their own key use this one, so a new computer goes straight to the map.
   - **Public URL** and **Behind a proxy**: leave empty and `0` for now. Set them when you make Couloir reachable from the internet ([below](#from-the-internet)).
   - **Backups to keep** `14` (under *Show more settings*, with *Other trusted addresses* and *Session secret*)
4. **Apply.** The template runs the container as `99:100` (nobody:users), the usual owner of appdata, so the files it creates are manageable from shares. The exceptions are `auth-secret`, `auth.db` and the `auth-*.db` snapshots, which only that user can read. The template also limits the container to 2 GB of memory (`--memory 2g` in *Extra Parameters*).
5. Create your account (Unraid terminal, or the container's console):
   ```sh
   docker exec -it couloir node dist-server/cli.js user add rob
   ```
   It asks for a password twice (at least 10 characters).

Open `http://<unraid-ip>:8080` and sign in.

### Without the template

```sh
docker run -d --name couloir --restart unless-stopped \
  --user 99:100 \
  --memory 2g \
  -p 8080:8080 \
  -v /mnt/user/appdata/couloir:/data \
  -e MAPTILER_KEY=your-key \
  ghcr.io/rprouse/couloir:latest
```

### Settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Port inside the container |
| `DATA_DIR` | `/data` | Where the databases, photos and backups live |
| `MAPTILER_KEY` | unset | Maptiler key for signed-in browsers that have none of their own |
| `BACKUP_KEEP` | `14` | Daily snapshots of each database kept in `backups/` (at least 1) |
| `PUBLIC_URL` | unset | The `https://` address Couloir is reached at from the internet. Turns on secure cookies, and only sign-ins from this address (and `TRUSTED_ORIGINS`) are accepted. Unset: LAN mode, plain `http://` works |
| `TRUST_PROXY` | `0` | `1` when Cloudflare Tunnel or a reverse proxy is in front: the sign-in rate limit then takes each visitor's address from `X-Forwarded-For` instead of seeing only the proxy |
| `TRUSTED_ORIGINS` | unset | More addresses to accept sign-ins from, comma-separated (e.g. `https://tower.tail1234.ts.net`) |
| `BETTER_AUTH_SECRET` | unset | Session-signing key, at least 32 characters. Unset: generated into `auth-secret` on first start. Changing it signs everyone out |

The startup log says which mode sign-in is in, e.g. `couloir auth: https://couloir.example.com (secure cookies)` or `couloir auth: LAN mode (no PUBLIC_URL)`. A `PUBLIC_URL` or `TRUSTED_ORIGINS` that isn't a full address stops the server with a message saying so.

## Accounts

Accounts are managed from the command line inside the container. Changes take effect at once; the server can keep running.

```sh
docker exec -it couloir node dist-server/cli.js user add <username> [--name "Full Name"]
docker exec -it couloir node dist-server/cli.js user reset-password <username>
docker exec -it couloir node dist-server/cli.js user list
docker exec -it couloir node dist-server/cli.js user remove <username>
```

- Usernames are 3–30 letters, digits, underscores or dots, and ignore case. Passwords need at least 10 characters.
- `reset-password` also signs that account out on every device. It's the answer to a forgotten password, and to a lost phone.
- `list` shows how many devices each account is signed in on.
- `remove` asks first; add `--yes` to skip the question. For now everyone shares one library, so removing an account doesn't remove anything from it.
- Without `-it` (in a script), the password is read from the first line of standard input: `echo "$PASSWORD" | docker exec -i couloir node dist-server/cli.js user add sam`.

Sessions last 60 days and renew as you use them, so a phone stays signed in. **Settings → Account → Sign out** ends the session on that device.

Five wrong passwords in a minute from one address blocks that address for the rest of the minute ("Too many attempts, try again in a minute.").

The container log has a line for each sign-in attempt, e.g. `couloir sign-in failed (401) from 203.0.113.7 user "rob"` (`ok`, `failed` or `rate-limited`). The address is only right when **Behind a proxy** matches your setup.

## Backups

**Don't export the data folder as a share others can read.** It holds the password hashes and the session key (`auth.db`, `auth-secret`, `backups/auth-*.db`). Couloir makes those files readable only by the user it runs as, but copies made by other tools may not keep that.

- **Daily database snapshots.** At startup and every 24 hours the server writes a consistent copy of each database to `backups/couloir-YYYYMMDD.db` and `backups/auth-YYYYMMDD.db` (UTC date) and keeps the newest `BACKUP_KEEP` of each. To take them now (before an update, say):
  ```sh
  docker exec couloir node dist-server/cli.js backup
  ```
- **Photos and `auth-secret` are not in those snapshots.** **Back up the whole data folder**, for example with the *Appdata Backup* plugin, which stops the container while it copies.
- **Off-box copy.** Settings → Backup → **Export backup…** makes a ZIP of the library, photos included. Keep one somewhere other than the server now and then. Accounts aren't in it.

Restoring is done on the server, not in the app:

- **The library from a database snapshot:** stop the container, replace `couloir.db` with a snapshot (deleting any `couloir.db-wal` and `couloir.db-shm` beside it), make sure `photos/` is intact, then start it.
- **Accounts from a snapshot:** the same with `auth.db` and an `auth-YYYYMMDD.db` (delete `auth.db-wal` and `auth.db-shm`). Keep `auth-secret` as it was; without it, the restored sessions don't work and everyone signs in again, which is harmless. If accounts are lost entirely, recreating them with `user add` is enough.
- **The library from a ZIP export:** copy the ZIP into the appdata folder (it's `/data` inside the container), then run:
  ```sh
  docker exec -it couloir node dist-server/cli.js restore /data/couloir-backup-2026-12-06.zip
  ```
  It shows what the ZIP holds and asks before writing. A restore *merges*: an item in the ZIP replaces the library's copy only when the ZIP's copy is newer, new items are added, and nothing is deleted. The container can keep running. Reload Couloir in the browser afterwards. Add `--yes` to skip the question (for scripts). Delete the ZIP from the appdata folder when you're done. The restore holds the whole ZIP in memory, so for a large library raise the container's limit first (`docker update --memory 8g --memory-swap 8g couloir`); applying the template again puts it back.

## Reaching it from other computers

### On your home network

Plain `http://<unraid-ip>:8080` works from any browser on the LAN, with **Public URL** empty. Browsers treat that address as insecure, so Couloir can't be *installed* as an app there. Everything else works.

### Tailscale (no exposure to the internet)

Install the Tailscale plugin on Unraid, then on the Unraid terminal run:

```sh
tailscale serve --bg http://localhost:8080
```

Couloir is then at `https://<unraid-machine-name>.<your-tailnet>.ts.net` with a real certificate, from any device on your tailnet: laptop, phone, at the trailhead. It works with **Public URL** empty, as does the LAN address. If signing in there is refused ("cross-origin request refused"), add the `https://…ts.net` address to **Other trusted addresses**. `tailscale serve status` shows the setup, and `tailscale serve reset` removes it.

### From the internet

Couloir can face the internet once it's behind HTTPS. Use one public address for it, set **Public URL** to that address, and set **Behind a proxy** to `1`.

- **Cloudflare Tunnel (no port forwarding).** Run `cloudflared` (the *Cloudflared* app on Unraid, or a container), create a tunnel in the Cloudflare dashboard (Zero Trust → Networks → Tunnels), and add a public hostname such as `couloir.example.com` pointing at `http://<unraid-ip>:8080`. Then set `PUBLIC_URL=https://couloir.example.com` and `TRUST_PROXY=1`.
- **A reverse proxy you already run** (SWAG, Nginx Proxy Manager) with a real certificate (Let's Encrypt). Proxy `https://couloir.example.com` to `http://<unraid-ip>:8080`, and set `PUBLIC_URL` and `TRUST_PROXY=1` the same way. Photo uploads can be several MB each, so raise the proxy's body-size limit (for nginx, `client_max_body_size 50m;`). Couloir itself refuses photo uploads over 50 MB and other writes over 25 MB (413). The proxy must add the visitor's address to `X-Forwarded-For` (both of these do by default). Forward only 443 to the proxy, never 8080 to Couloir.

Once **Public URL** is set:

- **Sign in through that address, at home too.** The session cookie is marked *Secure*, so browsers won't keep it on plain `http://<unraid-ip>:8080`, and sign-ins from other addresses are refused. To keep a second HTTPS address working, such as your Tailscale name, add it to **Other trusted addresses** (`TRUSTED_ORIGINS`).
- With **Behind a proxy** on, anyone who reaches port 8080 directly could fake their address to the sign-in rate limit. Keep 8080 on the LAN only, as above.
- **With an `https://` address, browsers remember to use HTTPS for that hostname for 180 days** (HSTS), on every port. Use a hostname that serves nothing over plain `http://`.

## Updating

Pull the new image (Unraid: **Check for updates**, then **Apply update**). Database migrations run automatically at startup, for both databases. A library database newer than the image, after a downgrade, makes the server refuse to start rather than risk it. Restore a snapshot from before the upgrade if you need to go back.

Updating from a version before sign-in: after the update, create your account (`user add`, [above](#accounts)). Until then, nobody can sign in. Sessions survive later updates and restarts because `auth-secret` lives in the data folder.

If a browser shows an old version after an update, reload it. The app checks for a new version on each load.

## Troubleshooting

- **Logs:** Docker tab → couloir → Logs. Startup prints the data directory, whether a Maptiler key is set, the sign-in mode and each backup. Sign-in attempts appear as `couloir sign-in …`, and BetterAuth's own warnings as `couloir auth warn: …`. Errors are prefixed `[couloir]`.
- **"internal error (reference 1a2b3c4d)":** search the log for the reference to see what went wrong.
- **Signing in does nothing, or the app signs out straight away:** the address in the browser doesn't match **Public URL**, or it's plain `http://` while **Public URL** is set. Open Couloir at exactly the Public URL, or add the address you use to **Other trusted addresses** (it must be `https://`).
- **"cross-origin request refused" (403):** the request came from an address Couloir doesn't trust. Same fix as above.
- **Everyone shares the sign-in limit, or "Too many attempts" for no reason:** Couloir sees only the proxy's address. Set **Behind a proxy** to `1`.
- **Forgot the password:** `docker exec -it couloir node dist-server/cli.js user reset-password <username>`.
- **"Couloir failed to start" in the browser:** the page loaded but the API didn't answer. Check that the container is running and healthy.
- **Permission errors on startup** (`EACCES ... mkdir '/data/photos'`): the data folder must be writable by the container user. With the template that's `99:100`: `chown -R nobody:users /mnt/user/appdata/couloir`. Mount a host path, as above. A *new named Docker volume* takes the image's ownership (the `node` user), so `--user 99:100` can't write to it.
- **Health:** `curl http://<unraid-ip>:8080/api/health` returns `{"ok":true,"schemaVersion":N}` without signing in. Docker also polls it, so the container shows as *healthy* or *unhealthy*.
