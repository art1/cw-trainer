# CW trainer

Self-hosted Morse code trainer, runs in your browser.

![Copying a group of K and M at 25 WPM](screenshots/practice.png)

Koch method with Farnsworth spacing: start with two characters at full speed, unlock the next at
90% accuracy. 41 characters (letters, digits, `. , ? / =`), in LCWO order.

> [!NOTE]
> Most of the code and docs in this project were written by AI.

## Quick start

```sh
git clone https://github.com/<owner>/cw-trainer.git && cd cw-trainer
docker compose up -d --build
```

→ http://localhost:8080. Progress is stored server-side in the `cw-data` volume.

## Modes

- **Copy groups**: 5-character groups, type what you hear. 90% over a 10-group session unlocks the next character.
- **Drill**: single characters, answer by keypress within 1.5 s (instant character recognition).
- **Play text**: plays whatever you type.

Defaults are 25 WPM character speed and 12 WPM effective. Keep character speed at 25+ and
close the gap with effective speed as you improve ([why](https://cwops.org/wp-content/uploads/2024/08/LCWO-ICR-Guidelines.pdf)).

Keys: `Enter` check · `Shift+Enter` replay · `Esc` stop · `↑`/`↓` on a value to step it.

## Configuration

| | |
| --- | --- |
| Port | `compose.yaml` binds `127.0.0.1:8080`. Use `"8080:8080"` for LAN access. There's no auth, so put a reverse proxy in front before exposing it further. |
| Data | `/data/state.json` in the container |
| Env | `PORT` (default `8080`), `DATA_DIR` (default `/data`) |

Backup / restore:

```sh
docker compose cp cw-trainer:/data/state.json .
docker compose cp state.json cw-trainer:/data/state.json
```

## Updating

```sh
git pull && docker compose up -d --build
# or, with image: ghcr.io/<owner>/cw-trainer:1 in compose.yaml
docker compose pull && docker compose up -d
```

Stored data is migrated on startup; the previous file is kept as `state.v<N>.<timestamp>.bak.json`.
Data from a newer version is never overwritten by an older one.

## Development

Node 24.

```sh
npm ci
npx playwright install chromium   # for test/e2e.test.js
npm test
npm start                         # data in ./data
```

- `public/index.html`: the app, single file, no build step
- `server.js`: static page + `GET`/`PUT /api/state` + `/healthz`, no dependencies
- `migrations.js`: schema migrations for stored progress

**Changing the stored format:** append a step to `migrations.js`, bump `SCHEMA` in
`public/index.html` (a test checks they match) and mirror the step in its `migrate()`.

**Releasing:** `git tag vX.Y.Z && git push origin vX.Y.Z` publishes
`ghcr.io/<owner>/cw-trainer` for amd64 and arm64 with SBOM and provenance. CI runs tests,
a container smoke test and a Trivy scan on every push and PR.

## Credits

Character order: [LCWO](https://lcwo.net). Timing: ARRL Farnsworth formula.
Speed guidance: [CWops](https://cwops.org/wp-content/uploads/2024/08/LCWO-ICR-Guidelines.pdf).
