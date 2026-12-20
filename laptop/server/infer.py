"""Turn a photo or a 2D sprite into a textured GLB with TripoSR (light model).

Runs on Joseph's laptop. TripoSR is an open image-to-3D model that fits in
4 GB of video memory at low settings (128 marching-cubes grid, 1024 texture).
No per-model credits, no cloud service.
"""

import base64
import io
import os
import sys
import threading
import time

import numpy as np
from PIL import Image

MC_RESOLUTION = int(os.environ.get("CC_MC_RES", "128"))
TEXTURE_SIZE = int(os.environ.get("CC_TEXTURE", "1024"))
CHUNK_SIZE = int(os.environ.get("CC_CHUNK", "4096"))
TARGET_HEIGHT = 1.7


# ---------------------------------------------------------------------------
#  Picture helpers
# ---------------------------------------------------------------------------

def decode_data_url(text):
    """data:image/png;base64,.... or plain base64 -> PIL image (RGB or RGBA)."""
    if not isinstance(text, str) or not text:
        raise ValueError("No picture was sent.")
    if text.startswith("data:"):
        text = text.split(",", 1)[1]
    raw = base64.b64decode(text, validate=False)
    if len(raw) > 16 * 1024 * 1024:
        raise ValueError("That picture is too large.")
    img = Image.open(io.BytesIO(raw))
    img.load()
    return img


def _fill_background(img):
    """Put a transparent (RGBA) cut-out on the neutral grey background TripoSR expects."""
    arr = np.array(img.convert("RGBA")).astype(np.float32) / 255.0
    rgb = arr[:, :, :3] * arr[:, :, 3:4] + (1.0 - arr[:, :, 3:4]) * 0.5
    return Image.fromarray((rgb * 255.0).astype(np.uint8))


def _resize_foreground(img, ratio=0.88):
    """Crop to the visible subject, keep it square and leave a small border."""
    arr = np.array(img)
    if arr.ndim != 3 or arr.shape[2] != 4:
        return img
    alpha = np.where(arr[..., 3] > 8)
    if alpha[0].size == 0:
        return img
    y1, y2, x1, x2 = alpha[0].min(), alpha[0].max(), alpha[1].min(), alpha[1].max()
    fg = arr[y1:y2 + 1, x1:x2 + 1]
    size = max(fg.shape[0], fg.shape[1])
    ph0, pw0 = (size - fg.shape[0]) // 2, (size - fg.shape[1]) // 2
    ph1, pw1 = size - fg.shape[0] - ph0, size - fg.shape[1] - pw0
    new_image = np.pad(fg, ((ph0, ph1), (pw0, pw1), (0, 0)), mode="constant")
    new_size = max(size + 2, int(round(size / ratio)))
    ph0 = (new_size - size) // 2
    pw0 = (new_size - size) // 2
    ph1 = new_size - size - ph0
    pw1 = new_size - size - pw0
    new_image = np.pad(new_image, ((ph0, ph1), (pw0, pw1), (0, 0)), mode="constant")
    return Image.fromarray(new_image)


def _has_real_alpha(img):
    if img.mode != "RGBA":
        return False
    a = np.array(img)[:, :, 3]
    return int(a.min()) < 200


def prepare_image(kind, raw_image, rembg_session=None):
    """Return the RGB image TripoSR sees, plus a short note for the progress log."""
    if kind == "sprite":
        img = raw_image.convert("RGBA")
        if not _has_real_alpha(img) and rembg_session is not None:
            try:
                from rembg import remove
                img = remove(img, session=rembg_session)
            except Exception:
                pass
        if _has_real_alpha(img):
            return _fill_background(_resize_foreground(img, 0.90)).convert("RGB")
        # Flat background sprite: centre it on grey without cutting anything.
        return _fill_background(_resize_foreground(img.convert("RGBA"), 0.94)).convert("RGB")

    # Photo: cut the person or object out of the background when rembg is ready.
    img = raw_image.convert("RGB")
    if rembg_session is not None:
        try:
            from rembg import remove
            cut = remove(img, session=rembg_session)
            if _has_real_alpha(cut):
                return _fill_background(_resize_foreground(cut, 0.86)).convert("RGB")
        except Exception:
            pass
    return img


# ---------------------------------------------------------------------------
#  TripoSR model (loaded once, kept on the GPU between jobs)
# ---------------------------------------------------------------------------

class ModelHolder:
    def __init__(self, app_dir, home):
        self.app_dir = app_dir
        self.home = home
        self.model = None
        self.device = "cpu"
        self.rembg_session = None
        self.loaded = False
        self.loading = False
        self.error = None
        self.gpu_name = ""
        self._lock = threading.Lock()

    def load(self):
        with self._lock:
            if self.loaded:
                return
            self.loading = True
            self.error = None
            try:
                os.environ.setdefault("HF_HOME", os.path.join(self.home, "models", "hf"))
                os.environ.setdefault("U2NET_HOME", os.path.join(self.home, "models", "u2net"))
                os.environ.setdefault("TORCH_HOME", os.path.join(self.home, "models", "torch"))
                triposr_dir = os.path.join(self.app_dir, "triposr")
                if triposr_dir not in sys.path:
                    sys.path.insert(0, triposr_dir)

                import torch
                from tsr.system import TSR

                weights = os.path.join(self.home, "models", "triposr")
                if not os.path.isfile(os.path.join(weights, "model.ckpt")):
                    raise RuntimeError(
                        "The model file is missing (models\\triposr\\model.ckpt). "
                        "Run Setup.bat on the laptop to download it."
                    )
                self.device = "cuda" if torch.cuda.is_available() else "cpu"
                if self.device == "cuda":
                    self.gpu_name = torch.cuda.get_device_name(0)
                model = TSR.from_pretrained(weights, config_name="config.yaml", weight_name="model.ckpt")
                model.renderer.set_chunk_size(CHUNK_SIZE)
                model.to(self.device)
                model.eval()
                self.model = model

                try:
                    import rembg
                    self.rembg_session = rembg.new_session("u2net")
                except Exception as exc:  # background cut-out is optional
                    print("rembg not ready, photos will be used as they are:", exc, flush=True)
                    self.rembg_session = None

                self.loaded = True
                print(f"Model ready on {self.device} {self.gpu_name}".strip(), flush=True)
            except Exception as exc:
                self.error = str(exc)
                print("Model failed to load:", exc, flush=True)
                raise
            finally:
                self.loading = False

    def info(self):
        return {
            "model_ready": self.loaded,
            "model_loading": self.loading,
            "model_error": self.error,
            "device": self.device,
            "gpu": self.gpu_name,
        }


# ---------------------------------------------------------------------------
#  Mesh finishing: orient, centre, scale, texture, GLB
# ---------------------------------------------------------------------------

def orient_mesh(vertices):
    """Same orientation as TripoSR's official output (Y up, front towards +Z)."""
    v = np.stack([vertices[:, 0], vertices[:, 2], -vertices[:, 1]], axis=1)
    v = np.stack([v[:, 2], v[:, 1], -v[:, 0]], axis=1)
    return v.astype(np.float64)


def normalize_mesh(vertices, height=TARGET_HEIGHT):
    """Centre on the vertical axis, stand on the ground (y = 0), about 1.7 m tall."""
    v = vertices - vertices.mean(axis=0)
    mn, mx = v.min(axis=0), v.max(axis=0)
    size = mx - mn
    span = float(max(size[0], size[1], size[2]))
    if span <= 1e-6:
        raise ValueError("The picture did not give a shape.")
    scale = min(height / max(float(size[1]), 1e-6), 1.9 / span)
    v = v * scale
    mn = v.min(axis=0)
    mx = v.max(axis=0)
    cx = (mn[0] + mx[0]) / 2.0
    cz = (mn[2] + mx[2]) / 2.0
    v[:, 0] -= cx
    v[:, 2] -= cz
    v[:, 1] -= mn[1]
    return v


def fix_winding(vertices, faces):
    """Flip the faces when the signed volume is negative, so normals face out."""
    v0, v1, v2 = vertices[faces[:, 0]], vertices[faces[:, 1]], vertices[faces[:, 2]]
    vol = float(np.einsum("ij,ij->i", v0, np.cross(v1, v2)).sum() / 6.0)
    if vol < 0:
        return faces[:, ::-1].copy()
    return faces


def bake_texture(vertices, faces, colors, size=TEXTURE_SIZE):
    """UV-unwrap with xatlas, then paint the mesh colours into a texture map.

    Returns vmapping, indices, uv (glTF / three.js convention: 0,0 = top-left)
    and the rgb texture (float32 HxWx3).
    """
    import xatlas

    atlas = xatlas.Atlas()
    atlas.add_mesh(vertices.astype(np.float32), faces.astype(np.uint32))
    opts = xatlas.PackOptions()
    opts.resolution = size
    opts.padding = 4
    opts.bilinear = True
    atlas.generate(pack_options=opts)
    vmapping, indices, uvs = atlas[0]
    vmapping = np.asarray(vmapping, dtype=np.int64)
    indices = np.asarray(indices, dtype=np.int64)
    uvs = np.asarray(uvs, dtype=np.float32)

    uv_gl = np.stack([uvs[:, 0], 1.0 - uvs[:, 1]], axis=1)
    cols = colors[vmapping].astype(np.float32)
    tex = np.full((size, size, 3), 0.5, dtype=np.float32)
    mask = np.zeros((size, size), dtype=bool)

    for tri in indices:
        i0, i1, i2 = int(tri[0]), int(tri[1]), int(tri[2])
        u0, v0 = float(uv_gl[i0, 0]), float(uv_gl[i0, 1])
        u1, v1 = float(uv_gl[i1, 0]), float(uv_gl[i1, 1])
        u2, v2 = float(uv_gl[i2, 0]), float(uv_gl[i2, 1])
        den = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2)
        if abs(den) < 1e-12:
            continue
        x0 = max(0, int(np.floor(min(u0, u1, u2) * size - 0.5)))
        x1 = min(size - 1, int(np.ceil(max(u0, u1, u2) * size - 0.5)))
        y0 = max(0, int(np.floor(min(v0, v1, v2) * size - 0.5)))
        y1 = min(size - 1, int(np.ceil(max(v0, v1, v2) * size - 0.5)))
        if x1 < x0 or y1 < y0:
            continue
        xs = (np.arange(x0, x1 + 1, dtype=np.float32) + 0.5) / size
        ys = (np.arange(y0, y1 + 1, dtype=np.float32) + 0.5) / size
        uu, vv = np.meshgrid(xs, ys)
        l0 = ((v1 - v2) * (uu - u2) + (u2 - u1) * (vv - v2)) / den
        l1 = ((v2 - v0) * (uu - u2) + (u0 - u2) * (vv - v2)) / den
        l2 = 1.0 - l0 - l1
        inside = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
        if not inside.any():
            continue
        rgb = (l0[..., None] * cols[i0] + l1[..., None] * cols[i1] + l2[..., None] * cols[i2])
        patch = tex[y0:y1 + 1, x0:x1 + 1]
        pmask = mask[y0:y1 + 1, x0:x1 + 1]
        patch[inside] = np.clip(rgb[inside], 0.0, 1.0)
        pmask[inside] = True

    # Grow the painted area a few pixels into the empty space (stops seams).
    for _ in range(4):
        pad = np.pad(tex, ((1, 1), (1, 1), (0, 0)), mode="edge")
        pm = np.pad(mask.astype(np.float32), ((1, 1), (1, 1)), mode="constant")
        acc = np.zeros_like(tex)
        cnt = np.zeros((size, size), dtype=np.float32)
        for dy in range(3):
            for dx in range(3):
                if dx == 1 and dy == 1:
                    continue
                sl = (slice(dy, dy + size), slice(dx, dx + size))
                acc += pad[sl] * pm[sl][..., None]
                cnt += pm[sl]
        fill = (~mask) & (cnt > 0)
        tex[fill] = acc[fill] / cnt[fill][:, None]
        mask[fill] = True

    return {"vmapping": vmapping, "indices": indices, "uv": uv_gl, "tex": tex}


def export_textured_glb(vertices, faces, colors, size=TEXTURE_SIZE):
    """Build the final GLB bytes with an embedded texture image."""
    import trimesh
    from trimesh.visual.material import PBRMaterial
    from trimesh.visual import TextureVisuals

    try:
        baked = bake_texture(vertices, faces, colors, size)
        vmapping = baked["vmapping"]
        image = Image.fromarray((np.clip(baked["tex"], 0, 1) * 255.0).astype(np.uint8), mode="RGB")
        material = PBRMaterial(
            name="Generated_Texture",
            baseColorTexture=image,
            metallicFactor=0.0,
            roughnessFactor=0.85,
            doubleSided=True,
        )
        mesh = trimesh.Trimesh(
            vertices=vertices[vmapping].astype(np.float32),
            faces=baked["indices"].astype(np.int64),
            visual=TextureVisuals(uv=baked["uv"].astype(np.float32), material=material),
            process=False,
        )
        mesh.metadata["name"] = "GeneratedModel"
        _ = mesh.vertex_normals  # compute smooth normals so the GLB has NORMAL data
        return mesh.export(file_type="glb")
    except Exception as exc:
        # Fall back to vertex colours: still a coloured GLB, just without a texture image.
        print("Texture baking failed, using vertex colours:", exc, flush=True)
        rgba = np.concatenate(
            [np.clip(colors, 0, 1), np.ones((colors.shape[0], 1), dtype=np.float32)], axis=1
        )
        mesh = trimesh.Trimesh(
            vertices=vertices.astype(np.float32),
            faces=faces.astype(np.int64),
            vertex_colors=(rgba * 255.0).astype(np.uint8),
            process=False,
        )
        return mesh.export(file_type="glb")


# ---------------------------------------------------------------------------
#  The full pipeline
# ---------------------------------------------------------------------------

def generate(holder, kind, data_urls, progress):
    """kind: 'photo' | 'sprite'. progress(percent, message). Returns GLB bytes."""
    if not data_urls:
        raise ValueError("No picture was sent.")
    progress(6, "Reading the picture…")
    raw = decode_data_url(data_urls[0])

    if not holder.loaded:
        progress(10, "Loading the 3D model on the laptop (first time after start-up)…")
        try:
            holder.load()
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError(
                "The 3D model is not loaded on the laptop (" + str(exc) + "). Run Setup.bat on the laptop."
            ) from exc
    model = holder.model
    import torch

    progress(16, "Cutting out the subject from the background…")
    image = prepare_image(kind, raw, holder.rembg_session)

    progress(28, "Running the light 3D model. This is the slow part…")
    with torch.no_grad():
        scene_codes = model([image], device=holder.device)
    if holder.device == "cuda":
        torch.cuda.empty_cache()

    progress(58, "Building the 3D shape…")
    with torch.no_grad():
        mesh = model.extract_mesh(scene_codes, True, resolution=MC_RESOLUTION)[0]
    if holder.device == "cuda":
        torch.cuda.empty_cache()

    vertices = np.asarray(mesh.vertices, dtype=np.float64)
    faces = np.asarray(mesh.faces, dtype=np.int64)
    try:
        colors = np.asarray(mesh.visual.vertex_colors)[:, :3].astype(np.float32) / 255.0
    except Exception:
        colors = np.full((vertices.shape[0], 3), 0.7, dtype=np.float32)
    if vertices.shape[0] < 30 or faces.shape[0] < 20:
        raise ValueError("No clear shape was found in this picture. Try a picture with one subject and a plain background.")

    vertices = normalize_mesh(orient_mesh(vertices))
    faces = fix_winding(vertices, faces)
    del mesh, scene_codes
    if holder.device == "cuda":
        torch.cuda.empty_cache()

    progress(76, "Painting the texture…")
    t0 = time.time()
    glb = export_textured_glb(vertices, faces, colors, TEXTURE_SIZE)
    print(f"GLB ready: {len(glb) // 1024} KB, {len(faces)} triangles, texture step {time.time() - t0:.1f}s", flush=True)
    progress(96, "Packing the .glb file…")
    return glb
