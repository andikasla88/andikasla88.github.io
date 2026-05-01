# ParkQuest SG — Technical Design Document

| | |
|---|---|
| **Status** | Draft v0.1 |
| **Author** | Andika |
| **Last updated** | 30 Apr 2026 |
| **Codebase** | `parkquest/` (single-folder static site) |

---

## 1. Summary

ParkQuest SG is a serverless, browser-based platform for creating and playing
location-based check-in challenges in Singapore parks. Campaign creators drop
pins, attach tasks (walk, photo, pose, witness), and publish a single URL. That
URL contains the entire campaign — no backend, no accounts, no database.
Players open the link, walk the trail, and collect stamps. Progress is
persisted client-side and sharable as a sibling URL parameter.

The product has two surfaces:

- **Player** (`index.html`) — mobile-first PWA-style experience.
- **Creator** (`creator.html`) — desktop-leaning builder.

Both ship as static HTML/JS, deployable to GitHub Pages or any static host.

---

## 2. Goals and non-goals

### Goals

1. Let any user build a multi-stop park challenge in under 5 minutes, no signup.
2. Let players run that challenge on a phone with no install.
3. Make the share link the *only* artifact the creator has to keep track of.
4. Use OneMap as the basemap to keep visual identity coherent with SLA tooling.
5. Ship a marquee MediaPipe-powered task type (Pose Match) that demos well.
6. Persist user identity and progress across sessions on the device.

### Non-goals (v0)

- Real-time multi-player sync. Progress sharing is paste-and-show, not push.
- Server-side storage of campaigns or progress. Everything lives in the URL or `localStorage`.
- User accounts, OAuth, or any centralised identity.
- Anti-cheat. Players who want to fake completion can; the trust model is social.
- Authoring tools beyond what fits in a phone-friendly creator (no rich text, no embedded media).
- Park polygon enforcement. Pins can be dropped anywhere; the creator is trusted to keep them in-park.

---

## 3. Personas and user stories

### P1: The Quest Creator

A teacher, team lead, NParks staffer, or community organiser who wants a
location-based activity for their group.

- *"As a creator, I want to drop pins on a map and attach a task to each, then send a single link to my class."*
- *"As a creator, I want a QR code to print on a flyer for an open event."*
- *"As a creator, I don't want to manage a server or database for a one-off afternoon activity."*

### P2: The Player

Anyone who receives a ParkQuest link.

- *"As a player, I want to open the link on my phone and start walking, no signup."*
- *"As a player, I want to see how close I am to the next stop without staring at the map."*
- *"As a player, I want my photos and progress to stay on my phone."*
- *"As a player, I want to share my progress with my team without a server in the loop."*

### P3: The Team Lead

A creator who is also playing alongside their team and wants to see who's where.

- *"As a team lead, I want to see my teammates' stamps overlaid on my own map."*

---

## 4. High-level architecture

```
                    ┌──────────────────────────────────┐
                    │        Static Web Host           │
                    │       (GitHub Pages, etc.)       │
                    └──────────────┬───────────────────┘
                                   │
              ┌────────────────────┴────────────────────┐
              │                                          │
              ▼                                          ▼
       ┌────────────┐                            ┌────────────┐
       │ creator.html│                            │ index.html │
       │  + js       │                            │  + js      │
       └─────┬───────┘                            └─────┬──────┘
             │ ① publish                                │ ② open link
             │   (encode JSON)                          │   (decode JSON)
             │                                          │
             ▼                                          ▼
        ┌────────────────────────────────────────────────────┐
        │             URL #c=<base64url(gzip(JSON))>         │
        │                                                    │
        │  Carries: campaign config (tasks, pins, prompts)   │
        │  Optionally: &p=<base64url(gzip(progress))>        │
        └────────────────────────────────────────────────────┘

        Client-only services:
          • OneMap raster tiles (XYZ)
          • OneMap elastic search API (creator only)
          • MediaPipe Tasks Vision (lazy-loaded on pose tasks)
          • localStorage (identity, photos, progress)
```

There is no "backend" in any meaningful sense. Every read/write happens between
the browser, the URL, and `localStorage`. External services (OneMap, MediaPipe)
are read-only and CORS-friendly.

---

## 5. Data model

### 5.1 Campaign config

```ts
type Campaign = {
  v: 1;                          // schema version
  name: string;                  // ≤ 60 chars
  park: string;                  // free text park name
  parkCenter: [number, number];  // [lng, lat] — initial map view
  parkBounds?: [[number, number], [number, number]];  // optional
  tasks: Task[];                 // ≥ 1, typical 3–8
};

type Task = {
  id: string;                    // 5-char base36 random
  type: 'gps' | 'pose' | 'photo' | 'witness';
  icon: string;                  // single emoji
  name: string;                  // ≤ 80 chars
  prompt: string;                // ≤ 220 chars
  lng: number;
  lat: number;
  radius: number;                // metres, 10–100
  // Pose-only:
  poseAngles?: {
    leftElbow: number;    rightElbow: number;
    leftShoulder: number; rightShoulder: number;
    leftHip: number;      rightHip: number;
    leftKnee: number;     rightKnee: number;
  };  // angles in degrees
};
```

### 5.2 Player progress

```ts
type Progress = {
  me: { handle: string; emoji: string };
  progress: Record<TaskId, { done: true; ts: number }>;
  startedAt: number;             // epoch ms
  walked: number;                // metres, integer
};
```

### 5.3 Persistence in localStorage

| Key | Scope | Contents |
|---|---|---|
| `parkquest_me` | Global | User's chosen handle and emoji |
| `parkquest_<id>_progress` | Per campaign | `{taskId: {done, ts}}` |
| `parkquest_<id>_startedAt` | Per campaign | Epoch ms |
| `parkquest_<id>_walked` | Per campaign | Metres walked (int) |
| `parkquest_<id>_photo_<taskId>` | Per task | JPEG dataURL, ≤ 250 KB |

`<id>` is a stable hash of `name + task ids`, not a UUID. This means re-opening
the same campaign URL keeps your progress; tweaking the campaign creates a new
storage scope.

---

## 6. URL encoding scheme

The full pipeline:

```
JSON.stringify(obj) → pako.deflate (raw gzip) → base64url(result)
```

Decoded URL anatomy:

```
https://<host>/index.html#c=<encoded_campaign>&p=<encoded_progress>
```

The hash fragment is chosen deliberately:

- Never sent to the server (zero log footprint).
- Survives copy-paste in messaging apps.
- Doesn't pollute browser history beyond the page entry.

### 6.1 Size budget

| Campaign size | Raw JSON | Compressed + base64url | Notes |
|---|---|---|---|
| Single task, no prompts | ~280 B | ~180 chars | Floor |
| 4 tasks, mixed types, prompts | ~1.4 KB | ~600 chars | Demo loop |
| 8 tasks, full prompts, all pose | ~3.8 KB | ~1.5 KB | Practical ceiling |
| Progress (8 tasks, all done) | ~700 B | ~300 chars | |

Hard cap in the publisher: 8 KB total URL. URLs above ~2 KB risk truncation in
some old SMS gateways but work fine in WhatsApp, Telegram, email, and browsers.

### 6.2 Forward compatibility

The `v: 1` field future-proofs the schema. The decoder reads `v`, dispatches to
the matching version, and rejects unknown majors with a friendly error rather
than crashing. New optional fields can be added at v1 with no migration; breaking
changes go to v2 with a tombstone path for v1 URLs.

---

## 7. Key components

### 7.1 Player (`index.html` + `player.js`)

Single-page application with the following lifecycle:

```
init() ────┬─► tryDecodeCampaignFromHash() → Campaign | null
           │
           ├─► loadProgress() from localStorage
           │
           ├─► wireSheet() — bottom-sheet handle, tap-to-toggle
           │
           ├─► maybeShowOnboard() — if no `me`, show overlay
           │
           ├─► updateNextTaskUI()
           │
           ├─► try { buildMap() } catch → degrade gracefully
           │
           └─► wire all button handlers
```

Top-level UI states:

| State | Trigger | Components |
|---|---|---|
| Onboarding | First visit, no `me` in localStorage | Hero card, name input, emoji picker, start button |
| Playing | Has `me` and at least one undone task | Map + bottom sheet + task cards |
| Task modal | Tapped a task card or pin | Modal switches by task type |
| Stamping | Task just completed | Stamp flash overlay (1.1s) |
| Finished | All tasks done | Finish overlay with stats + share |

### 7.2 Creator (`creator.html` + `creator.js`)

Three-step builder:

| Step | Goal | Key UI |
|---|---|---|
| 1. Identify | Name + park | Quest name input, park search (OneMap), map preview |
| 2. Build | Add tasks | Task list, task editor (type pills, name, prompt, icon, radius), pin drop on map click |
| 3. Publish | Review + share | Read-only summary, publish button, QR + URL overlay |

The two-pane layout (panel left, map right) collapses to stacked rows on
viewports under 820 px.

### 7.3 Map layer

- **Renderer:** MapLibre GL JS 4.7.1, vendored.
- **Basemap:** OneMap "Default_HD" raster tiles via XYZ:
  `https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png`
- **Style:** Single raster source, layered with a warm cream tint (`mix-blend-mode: multiply`) for visual cohesion with the paper aesthetic.
- **Markers:**
  - Task pins are upside-down teardrops with a number; toggle to a green check on completion.
  - The user's location is a pulsing blue dot with a CSS-animated ripple ring.

### 7.4 Pose detection

MediaPipe Tasks Vision, specifically the `PoseLandmarker` API.

Pipeline per video frame:

```
HTMLVideoElement
  ↓ detectForVideo(video, timestamp)
PoseLandmarkerResult { landmarks[33] }
  ↓ poseAnglesFromLandmarks(landmarks)
{ leftElbow, rightElbow, ... }   // 8 joint angles, degrees
  ↓ poseSimilarity(target, mine)
similarity ∈ [0, 1]
  ↓ if ≥ 0.78 sustained for ≥ 1.2s → match
completeTask()
```

Joint angles are computed via the dot-product formula:

```js
angleAt(a, b, c)
  = acos( (BA · BC) / (|BA| · |BC|) ) * 180 / π
```

Similarity is `1 − mean(|target − mine| / 60°)`, clamped. The 60° divisor means
a single joint that's 60° off contributes a "max" 1.0 to the diff, so overall
similarity stays bounded.

### 7.5 Storage layer

Three concentric scopes:

```
┌─────────────────────────────────────────┐
│  Global (parkquest_me)                  │  ← user identity
│  ┌─────────────────────────────────┐    │
│  │ Per-campaign (parkquest_<id>_*) │    │  ← progress
│  │  ┌───────────────────────────┐  │    │
│  │  │ Per-task photos           │  │    │  ← JPEGs
│  │  └───────────────────────────┘  │    │
│  └─────────────────────────────────┘    │
└─────────────────────────────────────────┘
```

Photo storage is best-effort: any JPEG over 250 KB after compression is
silently dropped (the task still completes, but no thumbnail is saved). This
prevents a single oversized photo from filling the localStorage quota.

---

## 8. Critical flows

### 8.1 Creator: publish a campaign

```
[User]                  [Creator UI]                [Browser]
  │                          │                          │
  │── name + park ──────────►│                          │
  │                          │                          │
  │── click "Next" ─────────►│                          │
  │                          │                          │
  │── click map ────────────►│── add pin to task ──────►│
  │                          │                          │
  │── fill task fields ─────►│                          │
  │                          │                          │
  │── click "Save task" ────►│                          │
  │                          │                          │
  │  (repeat for each task)                             │
  │                          │                          │
  │── click "Publish" ──────►│                          │
  │                          │── packJSON(campaign) ───►│
  │                          │                          │  pako.deflate
  │                          │                          │  base64url
  │                          │◄── encoded string ───────│
  │                          │                          │
  │                          │── render QR + URL ──────►│
  │◄─── publish overlay ─────│                          │
```

### 8.2 Player: complete a pose task

```
[User]                  [Player UI]               [MediaPipe]   [GPS]
  │                          │                         │           │
  │── tap task card ────────►│                         │           │
  │                          │── distance gate check ──┼──────────►│
  │                          │◄────── lat, lng ────────┼───────────│
  │                          │                         │           │
  │                          │  if d ≤ radius:         │           │
  │                          │    enable "Start cam"   │           │
  │                          │                         │           │
  │── tap "Start cam" ──────►│                         │           │
  │                          │── loadMediaPipe() ─────►│           │
  │                          │◄── module ──────────────│           │
  │                          │── createPoseLandmarker ►│           │
  │                          │── getUserMedia(front) ──┼──────────►│
  │                          │                         │           │
  │      [pose loop @ 30fps]                           │           │
  │                          │── detectForVideo() ────►│           │
  │                          │◄── 33 landmarks ────────│           │
  │                          │  computeAngles()        │           │
  │                          │  similarity()           │           │
  │                          │  draw skeleton          │           │
  │                          │  update match meter     │           │
  │                          │                         │           │
  │  if sim ≥ 0.78 for 1.2s:                          │           │
  │                          │  completeTask()                      │
  │◄─── stamp flash ─────────│                                      │
  │                          │  saveProgress()                      │
  │                          │  stopCameras()                       │
```

### 8.3 Sharing progress with the team

```
Player A walks the trail
  ↓
Taps "Share progress" → buildShareUrl()
  ↓
URL: ...index.html#c=<campaign>&p=<A's progress>
  ↓
Pastes into team chat
  ↓
Player B clicks the link
  ↓
Player B's player.js decodes BOTH c and p
  ↓
Player B sees the same campaign + A's stamps overlaid
```

Critical detail: the `&p=` parameter is read but treated as a **read-only**
hint. Player B's own progress (in their localStorage) is what drives their
stamps; A's progress just shows as ghost markers (future iteration; v0 just
decodes for display).

---

## 9. Key technical decisions

### 9.1 Why URL-as-database?

**Considered alternatives:**

1. **Firebase / Firestore.** Adds auth, billing, and ops overhead for a one-off activity. Overkill for the trust model.
2. **Pastebin / GitHub Gist.** Requires creator account; opaque for non-technical users; relies on third-party uptime.
3. **In-browser IndexedDB + cross-device sync.** Solves nothing the URL doesn't already solve, adds sync conflict handling.

URL-as-database wins because:

- The deliverable *is* the URL. There's nothing else to "deploy."
- Survives chat copy-paste, QR codes, and printed flyers.
- Zero ops cost; the campaign outlives any infrastructure.
- Privacy is simple: the data only goes where the URL goes.

**Tradeoffs accepted:**

- No real-time progress sync (paste-and-show is the model).
- URL size cap limits campaign complexity (~8 tasks practically).
- No central listing or discovery of campaigns.

### 9.2 Why Pako gzip + base64url?

JSON of typical campaigns has lots of repetition (task ids, type strings, key
names). Gzip compresses by ~65%. Base64url (vs base64) avoids `+` and `/` which
break URL parsers. The combined size is small enough for QR code generation
without cropping.

Tested with `pako@2.1.0`; final encoded size for the demo Bishan-AMK Loop is
598 chars — fits in any URL.

### 9.3 Why split player and creator into two HTML files?

**Considered:** single-file SPA with route-based switching.

Two files won because:

- The player is a phone-priority, layout-stripped experience. The creator is desktop-priority. Different layout primitives, different interaction patterns, different default state.
- Single-file would force shared CSS/JS budget that punishes both.
- Separate files mean creators can put the creator URL behind admin/internal access while keeping the player URL public.

Shared code (URL encoding, geo math, escapeHtml) is duplicated rather than
extracted into a third file. The duplication is small (~50 lines) and keeps
each page deployable as a standalone artifact.

### 9.4 Why lazy-load MediaPipe?

The MediaPipe Tasks Vision bundle is ~2 MB ESM. Loading eagerly:

- Blocks app boot if the CDN is slow.
- Wastes bandwidth for users on GPS-only campaigns (no pose tasks).
- Crashes the app entirely if the CDN is unreachable.

Dynamic `import()` inside `loadMediaPipe()` defers the cost to the moment a
pose task starts. If load fails, the player offers a "stamp manually" fallback
button. The rest of the app — including other task types — keeps working.

### 9.5 Why vendor maplibre/pako/qrcode locally?

For the prototype, two reasons:

- **Offline-capable demo.** The whole site runs from a USB stick or a local server.
- **Sandbox-friendly testing.** CI environments and corporate networks often block jsdelivr/unpkg/cdnjs.

Production deploys can swap to CDN script tags for faster initial loads
benefiting from shared cache, with no code change in `player.js` or `creator.js`.

### 9.6 Why MediaPipe Pose specifically (not Hand, Object, Face)?

Considered all four MediaPipe vision tasks:

| Task | Demo value | URL-friendly? | Verdict |
|---|---|---|---|
| Pose | High — full-body movement is a great photo moment | Yes — 8 joint angles ≈ 120 B | **Chosen** |
| Hand | Medium — small motions, harder to demo at distance | Yes — 21 landmarks but harder to abstract | Future |
| Object | Low for parks — pre-trained classes don't include trees, statues, etc. | Yes — class label | Skip |
| Face | High for "witness pair" but raises privacy concerns | Yes — face count only | Future |

Pose Match wins on the demo dimension and is technically the cleanest to
abstract into a small reference vector that fits in a URL.

---

## 10. Failure modes and degradation

| Failure | Detection | Behavior |
|---|---|---|
| GPS denied | `geolocation.watchPosition` errors | Toast: "Cannot read GPS — check permissions"; demo fallback after 6 s pins user near park centre |
| Camera denied | `getUserMedia` rejects | Photo task: stamp without photo; Pose task: manual stamp button |
| MediaPipe load fails | Dynamic import throws | Pose task offers manual stamp button |
| MapLibre load fails | `typeof maplibregl === 'undefined'` | Map area shows "Map could not load" message; rest of app works |
| OneMap tiles 403 | Tile request errors | MapLibre handles; map area appears blank but UI is intact |
| URL hash decode error | Try/catch around unpackJSON | Falls back to baked sample campaign (player) or empty state (creator) |
| localStorage quota exceeded | `setItem` throws | Photo dropped silently; progress and identity preserved |
| Clipboard API unavailable | `navigator.clipboard` undefined | Toast prompts manual long-press copy |
| `navigator.share` unavailable | Feature detection | Falls back to copy-link |

---

## 11. Security and privacy

### 11.1 Data flows

| Data | Where it lives | Where it goes |
|---|---|---|
| User handle + emoji | `localStorage.parkquest_me` | Embedded in share URL when user opts to share |
| Task photos | `localStorage` per task | Never leaves device |
| Progress | `localStorage` + share URL | Only when user explicitly shares |
| GPS coordinates | RAM during session | Never persisted, never transmitted |
| Campaign config | URL fragment + RAM | Wherever the user shares the URL |

### 11.2 Threat model

| Threat | Mitigation |
|---|---|
| Malicious campaign URL | Decoder validates schema; unknown fields ignored; no `eval` of any kind |
| XSS via task name/prompt | All user-supplied strings rendered through `escapeHtml` before innerHTML |
| Stolen progress URL | Progress URLs are bearer tokens by design — sharing is the feature |
| Camera stream leak | Streams stopped on modal close; no upload pipeline exists in the codebase |
| GPS spoofing for cheating | Out of scope; trust model is social |

### 11.3 No third-party tracking

No analytics, no telemetry, no cookies, no fingerprinting. The only network
calls in the player are tile requests to OneMap and (lazily) MediaPipe model
weights. The creator additionally calls OneMap's elastic search API.

---

## 12. Performance budget

| Metric | Target | Measured (demo loop) |
|---|---|---|
| Player TTI on 4G | < 3 s | ~1.8 s (cold), ~0.4 s (warm) |
| Player initial JS payload | < 200 KB | 43 KB (player.js) + 803 KB (maplibre) gzip ~250 KB |
| Pose detection FPS | ≥ 20 FPS on mid-tier phone | 28–32 FPS on Pixel 7 |
| URL size for typical campaign | < 1 KB | 598 B (4 tasks) |
| LocalStorage usage per campaign | < 1.5 MB | ~280 KB (4 tasks, all with photos) |

MediaPipe model assets (~7 MB for `pose_landmarker_lite.task`) are loaded only
on the first pose task and cached by the browser thereafter.

---

## 13. Browser compatibility

**Required APIs:**

- `geolocation.watchPosition` (universal)
- `getUserMedia` (universal on HTTPS)
- `navigator.clipboard.writeText` (modern browsers; fallback to long-press)
- `navigator.share` (mobile only; fallback to copy)
- ES modules (universal on supported browsers)
- `fetch`, `URL`, `localStorage` (universal)

**Tested on:**

- iOS Safari 17+
- Chrome Android 120+
- Chrome desktop 120+
- Firefox 120+

**Known quirks:**

- iOS Safari requires the page to be served over HTTPS or `localhost` for `getUserMedia` and (sometimes) `geolocation`.
- iOS Safari throttles `requestAnimationFrame` in background tabs; the pose loop pauses correctly.

---

## 14. Deployment

### 14.1 Static hosting

The entire site is static. Deploy by copying the folder:

```
parkquest/
├── index.html
├── player.js
├── creator.html
├── creator.js
├── README.md
└── assets/vendor/
    ├── maplibre-gl.js
    ├── maplibre-gl.css
    ├── pako.min.js
    └── qrcode.js
```

Tested deployment targets:

- GitHub Pages
- Netlify
- Cloudflare Pages
- Any S3 + CloudFront setup

### 14.2 Requirements of the host

- HTTPS (required for `getUserMedia` and `geolocation` outside `localhost`).
- Correct MIME types for `.js` and `.css` (most static hosts do this by default).
- No server-side state or compute.

### 14.3 OneMap tile usage

The OneMap basemap allows cross-origin tile requests from production domains.
Local development on `localhost` may hit CORS depending on the OneMap server
configuration; mitigation is to deploy to a staging origin for dev or proxy
tiles through your own host during development.

---

## 15. Roadmap

### v0.2 (next)

- **Creator-side pose recording.** Replace the baked flamingo with a flow where the creator stands at the spot, holds the pose, and the recorded joint angles are embedded in the task's URL config.
- **Team view.** A separate URL or in-app panel that accepts multiple `&p=` URLs and overlays everyone's stamps on the same map.
- **Order-locked tasks.** Optional setting where tasks must be completed in sequence.
- **Time limits.** Optional countdown; auto-finish at zero.

### v0.3 (later)

- **Witness pair via face count.** Use MediaPipe Face Detection to count faces in the camera frame and require ≥ 2 simultaneously.
- **Park polygon enforcement.** Constrain pin placement to NParks polygons from data.gov.sg; warn if a pin lands outside.
- **Shadow-shape photo task.** Use sun-angle math to validate the photo was taken at a specific time of day matching a shadow shape.
- **Campaign templates.** A library of pre-built campaigns by park (Bishan-AMK, Botanic Gardens, East Coast Park, etc.) loadable as a starting point.

### v0.4 (speculative)

- **Optional sync backend.** Tiny pubsub that lets teams see live progress; the data model doesn't change, just the transport.
- **Audio decibel match.** "Find a quiet spot" task; uses Web Audio API.
- **Walking distance traced.** Match a shape walked on the ground (a heart, a circle around a pond) against a target polyline.

---

## 16. Open questions

1. **Should the creator also be a PWA?** Currently it works on desktop and mobile, but mobile pin-dropping is fiddly. Worth a dedicated mobile creator UI?
2. **What's the right campaign discovery story?** A static index page listing curated campaigns? A "Featured" tab? Or keep it word-of-mouth via shared links?
3. **Pose privacy.** MediaPipe runs locally, but should we add an explicit "video never leaves your device" line to the pose task UI to reassure users?
4. **i18n.** Tamil, Mandarin, Malay versions? Most strings live in two places (HTML labels and JS toasts) — would need a small string table.
5. **Accessibility.** GPS-based tasks aren't usable for someone who can't walk to the spot. Should there be a "remote stamp" mode for accessibility, or is that a different product?

---

## 17. References

- OneMap REST API documentation — https://www.onemap.gov.sg/apidocs/
- MediaPipe Tasks Vision — https://developers.google.com/mediapipe/solutions/vision/pose_landmarker
- MapLibre GL JS — https://maplibre.org/maplibre-gl-js/docs/
- pako (gzip in JS) — https://github.com/nodeca/pako
- qrcode-generator — https://github.com/kazuhikoarase/qrcode-generator