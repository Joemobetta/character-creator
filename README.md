# Character Builder

A browser tool that builds a game character from simple shapes and downloads it
as a single `.glb` file for Unity or Godot. Built by Joegetta MoBetta LLC.

- Two character styles: **Low Poly** (the original flat-shaded builder) and
  **Anime** (toon look, big eyes, cel-shaded colours, anime hair and outfits).
- No build step, no framework, no server code for the builder. Plain HTML, CSS
  and JavaScript.
- Three.js r170 is **vendored locally** in `vendor/three/`, so the builder has
  no CDN or font dependency. Every part is generated in code. There are no
  external art files.
- The page verifies each exported `.glb` by loading it back with `GLTFLoader`
  before saving.
- A private **team chat** lives at `admin.html` (Supabase Auth, `cc_*` tables,
  private `cc-chat` bucket). Visitors to the builder never log in and nothing
  about their character leaves the browser.

Live site: https://character-creator-5fm.pages.dev
Repo: https://github.com/Joemobetta/character-creator

## Run it

The page uses ES modules and an import map, so it must be served over HTTP
(opening `index.html` from `file://` will not work).

```bash
# any static server works, for example:
python3 -m http.server 3000
# then open http://localhost:3000        (builder)
# and  http://localhost:3000/admin.html  (team chat)
```

There is nothing to install and nothing to build.

## Files

```
index.html              builder page, About section, import notes
admin.html              private team area (meta robots noindex, nofollow)
_headers                Cloudflare Pages header: X-Robots-Tag noindex on /admin and /admin.html
robots.txt              disallows /admin and /admin.html for crawlers
css/styles.css          builder styles (system fonts only)
css/extra.css           style picker and admin link
css/admin.css           team chat styles
src/parts.js            Low Poly DATA: colours, part styles, control schema
src/shapes.js           geometry helpers (box, frustum, taper, ico, cone, dome, mesh)
src/builder.js          Low Poly assembly: config -> named THREE.Group "Character"
src/styles/kit.js       shared style helpers: normalize, random, share code
src/styles/lowpoly.js   the Low Poly style wrapper (uses parts.js + builder.js)
src/styles/anime.js     the Anime style: parts, toon materials, assembly
src/styles/index.js     style registry (STYLES)
src/app.js              3D stage, style picker, controls panel, share links, GLB export
src/supabase-config.js  public Supabase URL + anon key (safe for the browser)
src/admin.js            team sign-in, chat, uploads, members panel
vendor/three/           three.js r170: three.module.min.js + OrbitControls, GLTFExporter,
                        GLTFLoader, BufferGeometryUtils
vendor/supabase/        supabase-js 2.x UMD build (used by admin.html only)
supabase/schema.sql     cc_* tables, row level security, cc-chat bucket policies
supabase/functions/cc-admin/index.ts   Edge Function for member management
STYLES.md               how to add a style, and the plan for realistic characters
```

All paths are relative, so the folder can be dropped into a sub-folder of
another static site (for example `special-effects/character-builder/`).

## How it works

1. `config` is one flat object, for example
   `{ style: 'lowpoly', head: 'round', hair: 'short', hairColor: '#5a3a24', ... }`.
   Option keys hold style ids; colour keys hold `#rrggbb` values.
2. Each style in `src/styles/` exposes `categories` (the controls schema),
   `defaults`, `createMaterials()`, `applyColors(materials, config)` and
   `build(config, materials)`. `src/styles/kit.js` derives the option sets and
   palettes from `categories`, and handles normalize / random / share code.
3. `app.js` shows the character on a stage with OrbitControls, builds the
   style picker and the controls panel from the current style, keeps the URL
   hash in sync, and exports the group with `GLTFExporter`.

### Model facts

- Scale: metres. Characters are about 1.80–1.90 m tall with gear. The soles
  rest on `y = 0`, centred on the origin. Characters face `+Z`.
- Geometry is flat-shaded, non-indexed triangles, so the browser preview looks
  the same as the file in Unity and Godot.
- Low Poly export: about 500–900 triangles, 20–40 meshes, 60–110 KB, 8–10
  materials. Anime export: about 1,000–1,500 triangles, 40–60 meshes,
  110–170 KB, 11–12 materials. No textures, cameras, lights or animations.
- Anime preview uses `MeshToonMaterial` with a 3-step gradient map. glTF has no
  toon material, so each toon material carries a standard twin in
  `userData.exportMaterial`; the export swaps to the twins and swaps back. The
  `.glb` uses standard PBR materials with the same names.

### Node names in the `.glb`

```
Character
├─ Torso            Torso_Shirt, Torso_Bib, Strap_L, ...   (from the outfit)
├─ Hips
├─ Leg_L, Leg_R
├─ Shoe_L, Shoe_R   Shoe_L_Sole, Shoe_L_Upper, ...
├─ Arm_L            Sleeve_L, Forearm_L (tee / school uniform), Hand_L
├─ Arm_R            Sleeve_R, Hand_R, Tool > Sword_Grip, ...   (Low Poly tools)
├─ Head             Neck, Head_Base, Jaw, Eye_L, Eye_R, Mouth (Anime),
│                   Eyes_L / Eyes_R groups (Anime), Hair > Hair_Cap, ...
│                   Hat  > Hat_Dome, Hat_Brim, ...
└─ Backpack         Pack / Roll, Pack_Strap_L, Pack_Strap_R     (optional)
```

Low Poly materials: `Skin`, `Hair`, `Clothing_Main` (outfit main colour),
`Clothing_Trim` (trim / second shirt colour), `Pants`, `Shoes`, `Gear` (hat and
backpack), `Tool`, `Eyes`, `Flame` (torch only).

Anime materials: `Skin`, `Hair`, `Clothing_Main`, `Clothing_Trim`, `Leggings`
(legs / socks), `Shoes`, `Gear` (bag), `Eye_White`, `Iris`, `Eye_Lash`,
`Eye_Shine`, `Mouth`.

### Export and the reload check

`Download .glb` runs `GLTFExporter.parseAsync(character, { binary: true })`,
then loads the bytes back with `new GLTFLoader().parseAsync(buffer, '')`. The
download only starts when the reloaded scene has meshes, feet within 2 cm of
`y = 0`, and a top between 1.6 m and 2.3 m. The status line shows the file size,
triangle count, mesh count and height that the check found. File names:
`lowpoly-character.glb` or `anime-character.glb`.

### Share links

The whole config is encoded as compact JSON → base64url and kept in the URL
hash: `#c=eyJzdHlsZSI6Imxvd3BvbHkiLC...`. The address bar is updated on every
change, including the first load. `Copy share link` copies the current URL. On
load (and on `hashchange`) the page decodes the hash, picks the style (default
`lowpoly` for old links without a `style` key) and fills in any invalid or
missing value with the style defaults. Nothing is uploaded or stored on a
server.

## Styles and packs

See **STYLES.md** for the style interface, how to add a style or character
type, and the honest plan for realistic characters (external `.glb` models,
PBR textures, a model picker). `src/parts.js` and `src/builder.js` still hold
the original Low Poly data and docs on adding hair, hats, outfits, shoes,
backpacks, tools and colours; the Low Poly style wraps them unchanged.

## Team chat (`admin.html`)

- Sign in with Supabase Auth (email + password). No public sign-up: the owner
  and admins add accounts in the Members panel.
- The owner account is `joseph@joemobetta.com` (role `owner`). Owner and admin
  accounts see the Members panel; agents can chat and upload only.
- Chat: chronological list with sender name, role badge, time, text and
  fenced code blocks with Copy buttons. The composer has a Text / Code block
  format switch (Ctrl/Cmd+Enter sends). Attachments support single or many
  files, multi-select, drag and drop, image previews, and signed download links
  for every file. The per-file limit is 100 MB (bucket `cc-chat`).
- Owner/admins add members from the Members tab. Enter an email: if a login
  already uses that email, that login is added to the team as it is (same
  password) with the chosen role. If no login uses the email, enter a password
  and a new login is created. They can also change role, disable / enable and
  remove. The owner row is protected on the server: it cannot be changed,
  disabled or removed. Members cannot change their own membership.
- Data lives in `public.cc_members`, `public.cc_messages`, `public.cc_attachments`
  (prefix `cc_`, separate from the other apps' `jm_` and `team_` tables) and the
  private bucket `cc-chat`. Row level security allows only active, signed-in
  members to read or write; anonymous requests are denied. Account changes go
  through the `cc-admin` Edge Function, which checks the caller's role with the
  service key on the server.
- The client holds only the Supabase URL and the public anon key
  (`src/supabase-config.js`). No service key or secret is in the repo or the
  browser. The Edge Function reads its service key from the Supabase secret
  `CC_SERVICE_KEY` (dashboard → Edge Functions → Secrets), falling back to the
  built-in `SUPABASE_SERVICE_ROLE_KEY`.
- Setup files: `supabase/schema.sql` (tables, functions, grants, RLS, bucket,
  storage policies, owner row) and `supabase/functions/cc-admin/index.ts`.

### If the team chat ever needs to be rebuilt

1. Run `supabase/schema.sql` in the Supabase SQL editor.
2. Set the secret `CC_SERVICE_KEY` to the project's `service_role` key.
3. Deploy the Edge Function `cc-admin` with `supabase/functions/cc-admin/index.ts`
   (JWT verification on).
4. The owner signs in at `/admin.html` with `joseph@joemobetta.com` and the
   existing Supabase password for that account.

## Deploy

No build step is required, so any static host works.

- **Cloudflare Pages**: connected to the repo (project `character-creator`).
  Build command: none. Output directory: `/` (repo root). Every push to `main`
  deploys automatically.
- **Beside the special-effects gallery**: copy the repo contents into
  `character-builder/` inside the gallery site, then link to it from the
  gallery.

## Accessibility and performance

- All controls are real `<button>` elements with pressed states. Tabs use the
  ARIA tab pattern with Left/Right/Home/End keys.
- The canvas is focusable: arrow keys orbit, `+` / `-` zoom, `Home` resets the
  view. OrbitControls also handles drag, wheel and pinch.
- `prefers-reduced-motion: reduce` turns off auto-rotate (also when it changes
  while the page is open) and CSS transitions.
- Auto-rotate pauses while the user drags and resumes 2.5 s after release.
- Rendering is on demand when the camera is still (no wasted frames).
- The builder makes no external requests and loads no web fonts or images.
  `admin.html` loads Supabase only on that page.
- `window.characterBuilder` exposes `getConfig()`, `getStyleId()`,
  `switchStyle(id)`, `buildGLB()` and `inspectGLB(buffer)` for debugging and
  automated checks.

## Limits

- The stylised models are static: no skeleton, no animation, flat colours
  only. Realistic characters are a separate, model-file based plan in
  STYLES.md.
- The preview and the download need WebGL. Without it the page shows a short
  message and turns the download off.
- The team chat refreshes every 12 s while the tab is visible (and on Refresh);
  there is no live push.
