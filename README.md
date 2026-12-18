# Low Poly Character Builder

A browser tool that builds a low poly game character from simple shapes and
downloads it as a single `.glb` file for Unity or Godot. Built by Joegetta
MoBetta LLC.

- No build step, no framework, no server code. Plain HTML, CSS and JavaScript.
- Three.js r170 is **vendored locally** in `vendor/three/`, so the tool works
  offline and has no CDN or font dependency.
- Every part is generated in code. There are no external art files.
- The page also verifies each exported `.glb` by loading it back with
  `GLTFLoader` before saving.

## Run it

The page uses ES modules and an import map, so it must be served over HTTP
(opening `index.html` from `file://` will not work).

```bash
# any static server works, for example:
python3 -m http.server 3000
# then open http://localhost:3000
```

There is nothing to install and nothing to build.

## Files

```
index.html              page markup, About section, import notes
css/styles.css          all styles (system fonts only)
src/parts.js            THE DATA FILE: colours, part styles, control schema, config helpers
src/shapes.js           low poly geometry helpers (box, frustum, taper, ico, cone, dome) + mesh()
src/builder.js          turns a config into the named THREE.Group "Character"
src/app.js              3D stage, controls panel, share links, GLB export + reload check
vendor/three/           three.js r170: three.module.min.js + OrbitControls, GLTFExporter,
                        GLTFLoader, BufferGeometryUtils
```

All paths are relative, so the folder can be dropped into a sub-folder of
another static site (for example `special-effects/character-creator/`).

## How it works

1. `config` is one flat object with 15 keys, for example
   `{ head: 'round', hair: 'short', hairColor: '#5a3a24', outfit: 'tee', ... }`.
   Option keys hold style ids; colour keys hold `#rrggbb` values.
2. `builder.js` → `buildCharacter(config, materials)` picks one style from each
   list in `parts.js`, calls its `build(ctx)` and returns one `THREE.Group`
   named `Character`. Style changes rebuild the group; colour changes only
   recolour the shared materials.
3. `app.js` shows that group on a stage with OrbitControls, builds the controls
   panel from `CATEGORIES` in `parts.js`, keeps the URL hash in sync, and
   exports the group with `GLTFExporter`.

### Model facts

- Scale: metres. The character is about 1.80 m tall (up to ~2.0 m with a hat).
  The soles rest on `y = 0`, centred on the origin. It faces `+Z`.
- Geometry is flat-shaded, non-indexed triangles, so the browser preview looks
  the same as the file in Unity and Godot.
- Typical export: 500–900 triangles, 20–40 meshes, 60–110 KB, 8–10 materials,
  no textures, no cameras, no lights, no animations, no skins.

### Node names in the `.glb`

```
Character
├─ Torso            Torso_Shirt, Torso_Bib, Strap_L, ...   (from the outfit)
├─ Hips
├─ Leg_L, Leg_R
├─ Shoe_L, Shoe_R   Shoe_L_Sole, Shoe_L_Upper, ...
├─ Arm_L            Sleeve_L, Forearm_L (tee only), Hand_L
├─ Arm_R            Sleeve_R, Hand_R, Tool > Sword_Grip, Sword_Blade, ...
├─ Head             Neck, Head_Base, Jaw (blocky), Eye_L, Eye_R,
│                   Hair > Hair_Cap, Hair_Spike_1, ...
│                   Hat  > Hat_Dome, Hat_Brim, ...
└─ Backpack         Pack / Roll, Pack_Strap_L, Pack_Strap_R     (optional)
```

Material names: `Skin`, `Hair`, `Clothing_Main` (outfit main colour),
`Clothing_Trim` (trim / second shirt colour), `Pants`, `Shoes`, `Gear` (hat and
backpack), `Tool`, `Eyes`, `Flame` (torch only).

### Export and the reload check

`Download .glb` runs `GLTFExporter.parseAsync(character, { binary: true })`,
then loads the bytes back with `new GLTFLoader().parseAsync(buffer, '')`. The
download only starts when the reloaded scene has meshes, feet within 2 cm of
`y = 0`, and a top between 1.7 m and 2.2 m. The status line shows the file size,
triangle count, mesh count and height that the check found.

### Share links

The whole config is encoded as compact JSON → base64url and kept in the URL
hash: `#c=eyJoZWFkIjoicm91bmQiLC...`. The address bar is updated on every
change, including the first load. `Copy share link` copies the current URL. On load (and on `hashchange`)
the page decodes the hash and fills in any invalid or missing value with the
default. Nothing is uploaded or stored on a server.

## Adding styles and packs

Everything lives in `src/parts.js`. Each style is a plain object:

```js
{ id: 'unique-id', name: 'Label shown in the panel', build(ctx) { return [ /* meshes */ ]; } }
```

`build(ctx)` returns meshes or groups made with the helpers from `shapes.js`
(`box`, `frustum`, `taper`, `ico`, `cone`, `cyl`, `dome`, `mesh`). Every mesh
needs a unique `name`; groups get a name too. `ctx` gives you:

| field | meaning |
| --- | --- |
| `ctx.m` | shared materials: `skin`, `hair`, `outfit`, `accent`, `pants`, `shoes`, `gear`, `tool`, `eyes`, `flame` |
| `ctx.fit` | head numbers: `cy` centre height, `top`, `rad` radius for headwear, `side` half-width at the ears, `face` front Z, `eyeY`, `eyeX` |
| `ctx.covered` | `true` when the current hat sets `coversTop: true` (hide hair that would poke through) |
| `ctx.frontZ(y)` / `ctx.frontSlope` | Z of the chest front at height `y`, for straps and badges |

Useful coordinates: torso spans `y = 0.86 … 1.46`; shoulders/arm pivots sit at
`(±0.365, 1.39, 0)`; the arm hangs down `-Y` and the hand centre is at arm-local
`(0, -0.555, 0)`; legs are at `x = ±0.128`, `y = 0.10 … 0.88`; shoes rest on
`y = 0`; the head sits above `y = 1.49` and hair/hats use `ctx.fit`.

Add an option's weight with `randomWeight` (default 1). `None` options use
`0.35`, so `Randomize` picks them less often.

### Add a hair style

```js
// in HAIRS
{
  id: 'pigtails', name: 'Pigtails',
  build(ctx) {
    if (ctx.covered) return [];            // hidden under a hat
    const f = ctx.fit;
    return [
      hairCap(ctx),                         // shared helper in parts.js
      mesh('Hair_Tail_L', ico(f.rad * 0.42, 1), ctx.m.hair, [-(f.side + 0.10), f.cy - 0.02, -0.03]),
      mesh('Hair_Tail_R', ico(f.rad * 0.42, 1), ctx.m.hair, [(f.side + 0.10), f.cy - 0.02, -0.03]),
    ];
  },
},
```

The Hair style and Hair colour controls update automatically.

### Add a hat

Add to `HATS`. Set `coversTop: true` if the hat hides the top of the hair.
`f.rad` is the head radius to fit around, `rim` is usually
`f.eyeY + 0.055`.

### Add an outfit

Add to `OUTFITS` with three parts:

```js
{
  id: 'hoodie', name: 'Hoodie',
  bareForearm: false,          // true = show skin below the sleeve
  front: [0.213, 0.163],       // chest front Z at the top and at the waist (for straps)
  build(ctx) { return group('Torso', mesh('Torso_Hoodie', frustum(0.62, 0.44, 0.47, 0.34, 0.60), ctx.m.outfit, [0, 1.16, 0])); },
  sleeve(ctx, side) { return [mesh(`Sleeve_${side}`, frustum(0.19, 0.185, 0.155, 0.155, 0.50), ctx.m.outfit, [0, -0.25, 0])]; },
},
```

`build` returns the torso group; `sleeve(ctx, 'L' | 'R')` returns arm-local
meshes (shoulder at `0,0,0`, arm pointing down `-Y`).

### Add a head, shoes, backpack or tool

- `HEADS`: give a `fit` block (see the existing three) and return the skull
  meshes. Eyes and the neck are added by `builder.js` from `fit`.
- `SHOE_STYLES`: `build(ctx, side, x)` returns the meshes for one foot, `x` is
  the foot's X offset.
- `BACKPACKS`: `build(ctx)` returns a group named `Backpack` or `null`.
- `TOOLS`: `build(ctx)` returns a group named `Tool` or `null`. Origin = the
  grip inside the right hand, tool points up `+Y`. `builder.js` positions it.

### Add colours

Add `{ name, hex }` entries to the matching list (`SKIN_TONES`, `HAIR_COLORS`,
`OUTFIT_COLORS`, `ACCENT_COLORS`, `PANTS_COLORS`, `SHOE_COLORS`,
`GEAR_COLORS`, `TOOL_COLORS`). To add a whole new colour control, add an entry
to a category in `CATEGORIES` with `{ type: 'color', key, label, palette }`,
add the key to `DEFAULT_CONFIG`, and map it to a material in `COLOR_MATERIALS`.

### Add a whole new part category (new tab)

1. Add the style list and export it from `parts.js`.
2. Add `{ id, label, controls: [...] }` to `CATEGORIES`, add the option key to
   `OPTION_SETS` and its default to `DEFAULT_CONFIG`.
3. If it needs its own paint, add a material slot in `MATERIAL_DEFS` in
   `builder.js` and use `ctx.m.<slot>` in the builder.
4. Build and attach it in `buildCharacter()` in `builder.js`.

No UI code changes are needed: the tabs, chips and swatches are generated from
`CATEGORIES`.

## Deploy

No build step is required, so any static host works.

- **Cloudflare Pages**: connect the repo (or use Direct Upload with `wrangler
  pages deploy . --project-name <name>`). Build command: none. Build output
  directory: the folder that contains `index.html` (repo root here).
- **Beside the special-effects gallery**: copy `index.html`, `css/`, `src/` and
  `vendor/` into `character-creator/` inside the gallery site, then link to
  `character-creator/` from the gallery (and add a link back to the gallery in
  the header nav of `index.html`).

## Accessibility and performance

- All controls are real `<button>` elements with pressed states. Tabs use the
  ARIA tab pattern with Left/Right/Home/End keys.
- The canvas is focusable: arrow keys orbit, `+` / `-` zoom, `Home` resets the
  view. OrbitControls also handles drag, wheel and pinch.
- `prefers-reduced-motion: reduce` turns off auto-rotate (also when it changes
  while the page is open) and CSS transitions.
- Auto-rotate pauses while the user drags and resumes 2.5 s after release.
- Rendering is on demand when the camera is still (no wasted frames).
- No external requests, no web fonts, no images. Three.js is ~0.7 MB minified
  and should be served with gzip or Brotli (Cloudflare does this by default).
- `window.characterBuilder` exposes `getConfig()`, `buildGLB()` and
  `inspectGLB(buffer)` for debugging and automated checks.

## Limits

- The model is static: no skeleton, no animation, flat colours only.
- The preview and the download need WebGL. Without it the page shows a short
  message and turns the download off.
