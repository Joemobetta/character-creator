# Styles and character types

This builder is a set of **named styles**. A style owns its own parts, colours,
materials and 3D assembly. The page, the live preview, randomize, reset, share
links and the `.glb` export are generic and work with every style.

Current styles (the old Low Poly and flat Anime styles were replaced):

| id | Name | What it is |
| --- | --- | --- |
| `anime` | Anime | Stylised game hero: larger head, slim proportions, big expressive eyes, bold hair shapes, bright colours. |
| `realistic` | Realistic | Modern game look: natural human proportions, sculpted face with nose, lips and ears, textured skin and practical outfits. |

Both styles share the engine in `src/styles/humanoid.js`:

- smooth, rounded meshes merged into one `SkinnedMesh` per material slot;
- a 19-bone humanoid skeleton with distance-based skin weights;
- canvas-painted detail textures (skin, hair, fabric, denim, leather) that are
  embedded in the exported `.glb`;
- three animation clips on every character: **Idle**, **Walk**, **Run**.

A style file (`anime.js`, `realistic.js`) only supplies a palette, defaults and
base data: a `spec` object with joint heights, head size, torso radii profile,
eye shape table and a few flags (`ears`, `eyeStyle`).

The old `lowpoly.js`, `parts.js`, `builder.js` and `shapes.js` files are kept
for reference but are no longer registered. Old share links with
`"style":"lowpoly"` load the first style (Anime) with default options.

## How to add a style (or a new character type)

1. **Create `src/styles/yourstyle.js`.** Export a style object with this shape
   (see `src/styles/lowpoly.js` for a small wrapper and `src/styles/anime.js`
   for a full example):

   ```js
   export const yourstyle = {
     id: 'yourstyle',            // short id used in share links (keep it stable)
     name: 'Your Style',         // label on the style button
     blurb: 'One short line.',   // small text under the label
     fileBase: 'yourstyle-character', // download name: yourstyle-character.glb
     categories: [               // controls schema; the panel builds itself from this
       { id: 'head', label: 'Head', controls: [
         { type: 'option', key: 'head', label: 'Shape', options: YOUR_HEADS },
         { type: 'color',  key: 'skin', label: 'Skin tone', palette: YOUR_SKIN_TONES },
       ] },
       // ... one entry per tab
     ],
     defaults: YOUR_DEFAULT_CONFIG, // starter character; one key per control above
     createMaterials(),             // returns shared materials, named like 'Skin', 'Hair'
     applyColors(materials, config),// copies the colour keys of a config onto the materials
     build(config, materials),      // returns a THREE.Group named 'Character'
   };
   ```

2. **Register it in `src/styles/index.js`.** Import the object and add it to
   the `STYLES` array. That adds the style button, its controls, its share code
   and its export automatically.

3. **Follow the model rules** so the `.glb` stays clean in Unity and Godot:
   - root group named `Character`, one metre = one unit, feet at `y = 0`,
     character faces `+Z`;
   - named parts (`Head`, `Arm_L`, `Arm_R`, `Leg_L`, `Leg_R`, `Shoe_L`,
     `Shoe_R`, `Hair`, `Hat`, `Backpack`, ...);
   - geometry made with `src/shapes.js` helpers, which flatten to flat-shaded
     triangles;
   - **materials must export as glTF PBR materials.** Use
     `MeshStandardMaterial` or `MeshBasicMaterial` (like Low Poly). If the
     style needs special preview materials (Anime uses `MeshToonMaterial`),
     give each preview material a standard twin in
     `material.userData.exportMaterial`; the export step swaps to the twins
     for the `.glb` and swaps back afterwards. The `.glb` keeps the same
     material names either way.

4. **Test:** switch to the style in the browser, randomize a few times, copy a
   share link and reopen it, download the `.glb`, then import it once in Godot
   (and Unity with glTFast). The reload check in the export bar also reports
   mesh count, triangle count and height.

The shared helpers live in `src/styles/kit.js` (config normalize / random,
share-link encode / decode) and `src/app.js` (stage, panel, export). You do
not need to edit those to add a style, unless you want a new control type.

`src/parts.js` and `src/builder.js` still hold the original Low Poly data and
assembly; `src/styles/lowpoly.js` wraps them unchanged.

## Share links

The config is stored as compact base64url JSON in the URL hash (`#c=...`). It
now starts with `"style":"<id>"`. Links made before styles existed have no
`style` key and load as `lowpoly`, so old share links still work.

## Going beyond low poly: realistic characters

The builder makes stylised characters from small primitive shapes. It does not
claim Fortnite-level or photoreal quality, and this repo contains no realistic
models or textures. Realistic live-action looking characters are a different
problem: they need sculpted meshes, real textures and much more geometry than a
browser can build from boxes and spheres. The honest path is to **load
finished model files** and keep the builder for colours and swapping parts.

A practical plan:

1. **Add a `public/models/` folder** with licensed or original character
   `.glb` files (human scan or sculpted base meshes with PBR textures inside
   the `.glb`). Record the licence and source of each file in a manifest, for
   example `public/models/manifest.json`:

   ```json
   [
     { "id": "hero-a", "name": "Hero A", "file": "hero-a.glb", "licence": "CC0", "source": "..." }
   ]
   ```

2. **Add a `realistic` style that loads models instead of building them.**
   It uses the same style interface, but `build(config, materials)` returns an
   `Object3D` loaded from `public/models/<file>` with `GLTFLoader`. The style
   button can say clearly: "Realistic (model files)".

3. **Make a style picker that can load external models.** The current picker
   in `src/app.js` switches styles in memory; extend it with a model list read
   from the manifest. When a model is chosen, show it on the same stage with
   the same camera, and keep the colour controls only for features the model
   actually allows (for example a tint on a named material).

4. **PBR textures and lighting.** Realistic models use image textures (base
   colour, normal, roughness/metallic) and need an environment light
   (`RoomEnvironment` or an HDRI) to look right. Add the environment texture
   to `public/` (not `vendor/three/`, which is the pinned library), then apply
   `scene.environment` so metals and skin react to light. Keep flat colours as
   a fallback for the stylised styles.

5. **Keep the runtime light.** One model at a time on the stage. Use
   `DRACOLoader` or `MeshoptDecoder` only if a model needs it, and keep the
   decoder files in `vendor/three/` so the site still has no build step. Large
   models should be loaded on demand, not on first page load.

6. **Export.** Realistic models already are `.glb`, so "Download .glb" can
   simply return the loaded file bytes, or export the current scene with
   `GLTFExporter` when the user changed a colour. Test the result in Unity
   (glTFast) and Godot the same way as the stylised styles.

7. **Be clear in the UI.** Label the style as "model based" and name the
   source of each model. Do not show invented "realistic" screenshots or
   promise film or game quality that the files do not have.

Steps 1–3 are enough for a first realistic style. Step 4 is what makes it look
good. None of it changes the Low Poly or Anime styles.

## Team chat admin (separate from styles)

The private team area is `admin.html` (`src/admin.js`, `css/admin.css`). It
uses Supabase Auth, the `cc_*` tables and the private `cc-chat` storage bucket
(`supabase/schema.sql`), plus the `cc-admin` Edge Function
(`supabase/functions/cc-admin/index.ts`) for member management. The owner
account is `joseph@joemobetta.com`. Only the owner and admins see the Members
panel, and the owner row is protected on the server.
