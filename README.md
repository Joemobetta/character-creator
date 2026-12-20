# Character Builder

A browser tool that builds a game character from simple shapes and downloads it
as a single `.glb` file for Unity or Godot. Built by Joegetta MoBetta LLC.

- Two smooth, rigged character styles: **Anime** (larger head, slim game
  proportions, big eyes, bold hair, bright colours) and **Realistic** (natural
  human proportions, sculpted face with nose, lips and ears, textured skin
  and practical outfits).
- Every character is skinned to a 19-bone humanoid skeleton and plays three
  built-in clips: **Idle**, **Walk** and **Run**.
- Detail textures for skin, hair, cloth, denim and leather are painted on a
  canvas at run time and embedded in the exported `.glb`.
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
css/extra.css           style picker, animation bar and admin link
css/admin.css           team chat styles
src/styles/humanoid.js  shared engine: rig + smooth skinned meshes, face, hair,
                        outfits, accessories, canvas textures, Idle/Walk/Run clips
src/styles/anime.js     Anime style: palette + spec (proportions, eye shapes)
src/styles/realistic.js Realistic style: palette + spec (proportions, eye shapes)
src/styles/kit.js       shared style helpers: normalize, random, share code
src/styles/index.js     style registry (STYLES = [anime, realistic])
src/app.js              3D stage, animation mixer, style picker, controls panel,
                        share links, GLB export with animations
src/parts.js, src/shapes.js, src/builder.js, src/styles/lowpoly.js
                        the original Low Poly data and helpers (kept, not used by
                        the builder any more since the styles were replaced)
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
   `{ style: 'anime', height: 'average', build: 'slim', face: 'sharp', hair: 'spiky', ... }`.
   Option keys hold style ids; colour keys hold `#rrggbb` values.
2. Each style in `src/styles/` exposes `categories` (the controls schema),
   `defaults`, `createMaterials()`, `applyColors(materials, config)` and
   `build(config, materials)`. `src/styles/kit.js` derives the option sets and
   palettes from `categories`, and handles normalize / random / share code.
   Both current styles delegate `build` to `src/styles/humanoid.js`.
3. `app.js` shows the character on a stage with OrbitControls, builds the
   style picker and the controls panel from the current style, keeps the URL
   hash in sync, plays the animation clips with `AnimationMixer`, and exports
   the group with `GLTFExporter`.

### Model facts

- Scale: metres. Characters are about 1.66–1.98 m tall with hair, depending on
  the Height option. The soles rest on `y = 0`, centred on the origin.
  Characters face `+Z`.
- Smooth-shaded (NOT flat) indexed geometry. Each material slot is one
  `SkinnedMesh`; skin weights are computed from vertex distance to the bone
  segments, so elbows, knees and the waist bend smoothly.
- Export: about 3,500–4,500 triangles, 11–12 merged skinned meshes, 19 bones,
  11–12 PBR materials with embedded canvas textures, and the Idle, Walk and
  Run clips. File size is about 1 MB. No cameras or lights.
- Materials are `MeshStandardMaterial` with canvas detail maps (`Skin`, `Hair`,
  `Clothing_Main`, `Clothing_Trim`, `Pants`, `Shoes`, `Accessory`, `Shirt`).
  The `.glb` embeds those textures as PNG.
- Animations are ordinary glTF node animations on the bones (`Hips`, `Spine`,
  `Chest`, `Neck`, `Head`, `Shoulder_*`, `UpperArm_*`, `LowerArm_*`, `Hand_*`,
  `UpperLeg_*`, `LowerLeg_*`, `Foot_*`). The preview plays them with
  `AnimationMixer`; the export passes them to `GLTFExporter`.

### Node names in the `.glb` (current styles)

```
Character                 (root, scaled for height)
├─ Hips > Spine > Chest > Neck > Head
│  ├─ Shoulder_L > UpperArm_L > LowerArm_L > Hand_L
│  └─ Shoulder_R > UpperArm_R > LowerArm_R > Hand_R
├─ UpperLeg_L > LowerLeg_L > Foot_L
├─ UpperLeg_R > LowerLeg_R > Foot_R
└─ Skinned meshes: Body_Skin, Hair, Clothing_Main, Clothing_Trim, Pants,
   Shoes, Accessory, Shirt, Eye_White, Eye_Iris, Eye_Lash, Lips
```

Clips: `Idle` (2.4 s), `Walk` (1.0 s), `Run` (0.68 s), all looping.

### Old Low Poly node names (legacy)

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

`Download .glb` runs `GLTFExporter.parseAsync(character, { binary: true, animations })`,
then loads the bytes back with `new GLTFLoader().parseAsync(buffer, '')`. The
download only starts when the reloaded scene has meshes, feet within 2 cm of
`y = 0`, a top between 1.6 m and 2.3 m, and (when the style has clips) at least
one animation. The status line shows the file size, triangle count, mesh count,
animation names, bone count and height that the check found. File names:
`anime-character.glb` or `realistic-character.glb`.

### Share links

The whole config is encoded as compact JSON → base64url and kept in the URL
hash: `#c=eyJzdHlsZSI6ImFuaW1lIiwi...`. The address bar is updated on every
change, including the first load. `Copy share link` copies the current URL. On
load (and on `hashchange`) the page decodes the hash, picks the style (unknown
or old `lowpoly` ids fall back to the first style, Anime) and fills in any
invalid or missing value with the style defaults. Nothing is uploaded or stored
on a server.

## Styles and packs

See **STYLES.md** for the style interface, how to add a style or character
type, and the honest plan for realistic characters (external `.glb` models,
PBR textures, a model picker). The old Low Poly data in `src/parts.js` and
`src/builder.js` is kept for reference only.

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
  while the page is open), pauses the animation on load until Play is pressed,
  and turns off CSS transitions.
- Auto-rotate pauses while the user drags and resumes 2.5 s after release.
- Rendering is on demand when the camera is still (no wasted frames).
- The builder makes no external requests and loads no web fonts or images.
  `admin.html` loads Supabase only on that page.
- `window.characterBuilder` exposes `getConfig()`, `getStyleId()`,
  `switchStyle(id)`, `buildGLB()`, `inspectGLB(buffer)`, `getAnimations()`,
  `getCurrentAnimation()`, `setAnimation(name)`, `playClip(name, restart)` and
  `toggleAnimPause()` for debugging and automated checks.

## Limits

- The characters are built from smooth primitives in the browser, so they
  look like clean stylised game characters, not film or 3D-scan quality. For
  photo-based or sculpted characters see the external model plan in STYLES.md.
- The preview and the download need WebGL. Without it the page shows a short
  message and turns the download off.
- The team chat refreshes every 12 s while the tab is visible (and on Refresh);
  there is no live push.
