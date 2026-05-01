# ParkQuest SG

A serverless, browser-based platform for creating and playing location-based
check-in challenges in Singapore parks. Drop pins on a map, attach tasks, and
share a single URL — no backend, no accounts, no database.

## Files

```
parkquest/
├── index.html      # Player (mobile-first)
├── player.js
├── creator.html    # Creator (desktop-leaning)
├── creator.js
├── parkquest_tdd.md
└── README.md
```

Vendor libraries (MapLibre GL, Pako, qrcode-generator) and the MediaPipe pose
model are loaded from public CDNs, so there is nothing to install or build.

## Deploy to GitHub Pages

1. Create a new GitHub repo and push these files to the root (or to a `/docs`
   folder, or a `gh-pages` branch — any of GitHub Pages' standard layouts).
2. In **Settings → Pages**, set the source to your branch (and `/docs` if you
   used that folder).
3. Visit `https://<user>.github.io/<repo>/creator.html` to build a quest.
4. Publish from the creator — it generates a link to `index.html#c=…` that
   you share.

GitHub Pages serves over HTTPS, which is required for `getUserMedia` (camera)
and `geolocation` to work.

## Local testing

You can open `creator.html` and `index.html` directly in a browser, but
geolocation and camera APIs typically require `https://` or `localhost`. The
simplest local dev server:

```bash
# Python
python -m http.server 8080

# or Node
npx serve .
```

Then visit `http://localhost:8080/creator.html`.

## How it works

- **Creator** turns your tasks into JSON, gzips it with Pako, base64url-encodes
  the result, and puts it in the URL hash: `index.html#c=<encoded>`.
- **Player** decodes that hash, renders the map (OneMap raster tiles), tracks
  GPS, and stamps tasks as you complete them. Progress is stored in
  `localStorage` under a per-campaign key, so re-opening the same URL keeps
  your stamps.
- **Sharing progress** appends `&p=<encoded>` to the URL — readers see your
  stamps overlaid on the same map.

Browser requirements: any modern Chrome, Safari, or Firefox. Pose tasks need
WebGL and `getUserMedia`.

See [parkquest_tdd.md](parkquest_tdd.md) for the full technical design.
