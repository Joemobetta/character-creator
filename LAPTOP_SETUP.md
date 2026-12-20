# 3D laptop setup — Photo to 3D and Sprite to 3D

This turns Joseph's Windows laptop (NVIDIA GTX 1650, 4 GB video memory) into a
private 3D service for https://character-creator-5fm.pages.dev. It runs the
open **TripoSR** image-to-3D model locally, so there are **no per-model
credits**. Photos go from the website to the laptop through a secure Cloudflare
tunnel. No router port is opened.

You only do this once. After that, turn the laptop on and it works by itself.

---

## Part A — Cloudflare tunnel (one time, about 2 minutes)

The laptop needs a private door from Cloudflare to `cc-api.joemobetta.com`.
This is done in the Cloudflare dashboard because it needs your login.

1. Open **https://one.dash.cloudflare.com** and log in with the Cloudflare
   account that owns **joemobetta.com**.
2. If this is your first time in Zero Trust: click **Set up Zero Trust**, pick
   the **Free** plan (no paid plan is needed), and finish the short wizard.
3. In the left menu click **Networks → Tunnels**, then **Create a tunnel**.
4. Choose **Cloudflared** and click **Next**.
5. Name the tunnel **`cc-laptop-3d`** and click **Save tunnel**.
6. The next page shows a command for Windows that contains a long line
   starting with `eyJ...`. That long line is the **tunnel token**.
   Click the copy icon to copy the whole command, or select just the token
   text starting with `eyJ`. Keep it handy for Part B.
7. Click **Next**. On the **Public hostname** tab fill in:
   - **Subdomain:** `cc-api`
   - **Domain:** `joemobetta.com`
   - **Path:** leave empty
   - **Service → Type:** `HTTP`
   - **Service → URL:** `localhost:8765`
   - Leave the other settings alone. Click **Save tunnel**.

That is all in Cloudflare. It creates the address
`https://cc-api.joemobetta.com` and sends it to the laptop through the tunnel.

> The tunnel token is private. It is **not** in the GitHub repository. You paste
> it once when Setup.bat asks for it.

---

## Part B — Run the one-click setup on the laptop (one time)

1. On the laptop, open **https://github.com/Joemobetta/character-creator/archive/refs/heads/main.zip**.
   The browser downloads `character-creator-main.zip`.
2. Right-click the zip → **Extract All…** → Extract.
3. Open the extracted folder, then open the **`laptop`** folder.
4. Double-click **`Setup.bat`**.
   - Windows asks for administrator rights → click **Yes**.
   - A black window opens and guides you.
5. When it asks **“Paste the tunnel token here”**, right-click in the window
   (right-click pastes) and press **Enter**.
6. Wait. The first run downloads about **5 GB** and takes **10–25 minutes**
   on a normal connection. The window shows each of the 8 steps. Do not close
   it. If the internet drops, run `Setup.bat` again — it resumes.
7. When you see **ALL DONE**, close the window. The browser opens the
   character builder.

What Setup.bat installs (all in `C:\CharacterCreator3D`, nothing else changes):

- Python 3.11 and a private Python environment
- PyTorch with CUDA 11.8 and the TripoSR packages
- TripoSR model weights (`models\triposr\model.ckpt`, 1.7 GB)
- `cloudflared` (the tunnel program)
- Server files in `C:\CharacterCreator3D\app`
- Two auto-start items:
  - Task **CharacterCreator3D-Server** — starts the 3D server at every boot
  - Windows service **cloudflared** — starts the tunnel at every boot

---

## Part C — Keep the laptop reachable

- Keep the laptop **plugged in**, and do not let it sleep while plugged in:
  **Settings → System → Power & battery → Screen and sleep** → set
  **“Put my device to sleep”** to **Never** for “When plugged in”
  (Windows 10: **Settings → System → Power & sleep → Sleep: Never**).
- If you close the lid, set **“When I close the lid: Do nothing”** in
  **Control Panel → Power Options → Choose what closing the lid does** (plugged in).
- Wi-Fi or network cable must be connected. The laptop only makes **outgoing**
  connections; no firewall rule or port forward is needed.

If the laptop is off or asleep, the website shows **“The 3D laptop is offline”**
with the steps to turn it on. The normal character builder still works.

---

## Part D — How the website knows the laptop is online

1. The website calls **https://cc-api.joemobetta.com/health**.
2. Cloudflare sends that request through the tunnel to `cloudflared` on the
   laptop, which passes it to the local server on `127.0.0.1:8765`.
3. If the server answers `{"service":"cc-laptop-3d", ...}` within 9 seconds,
   the window shows **“3D laptop: online”**. If not, it shows the offline panel.
4. Every upload also carries a shared key (`X-CC-Key`). The laptop refuses
   calls without it, and only accepts calls from the character builder site.

Making a model: the picture goes to the laptop, the laptop builds the model and
returns a `.glb` file. The website shows progress and puts the model in the
same viewer as the built characters. The model then sits in the viewer as a
**static mesh** (no skeleton) with an embedded texture; you can turn it and
download it with **Download .glb**.

---

## Limits (shown in the website too)

- This is the **light model at low settings** (128 grid, 1024 texture) so it
  fits 4 GB of video memory. Shapes are simple, colours are basic, and small
  details (fingers, faces, thin parts) are rough.
- One model usually takes **1–2 minutes**. One job runs at a time; a short
  queue is fine. The first job after turning on the laptop takes longer while
  the model loads onto the video card.
- The photo flow uses the **first** photo when you pick more than one.
- Close games and other 3D programs on the laptop while making models, or the
  video card can run out of memory.

---

## If something goes wrong

| Problem | What to do |
|---|---|
| Setup stops at PyTorch | Check the internet and run `Setup.bat` again. |
| Setup stops at the model download | Run `Setup.bat` again; the download resumes. |
| Window says the server did not answer | Open `C:\CharacterCreator3D\logs\server.log`. Another program may use port 8765. Run `Setup.bat` again. |
| Site says offline, but Setup said ALL DONE | In the Cloudflare dashboard open **Networks → Tunnels → cc-laptop-3d → Configure → Public hostname** and check: Subdomain `cc-api`, Domain `joemobetta.com`, Type `HTTP`, URL `localhost:8765`. Save, wait 1 minute. |
| Tunnel service stopped | Open PowerShell as administrator and run `Start-Service cloudflared`. Or run `Setup.bat` again. |
| Server stopped | Open PowerShell as administrator and run `schtasks /Run /TN CharacterCreator3D-Server`. Or just reboot. |
| Want to check it yourself | Open **https://cc-api.joemobetta.com/health** in a browser. You should see `cc-laptop-3d`. |

To remove everything: run `schtasks /Delete /TN CharacterCreator3D-Server /F`,
run `C:\CharacterCreator3D\bin\cloudflared.exe service uninstall`, then delete
`C:\CharacterCreator3D`. In Cloudflare delete the tunnel `cc-laptop-3d` (this
also removes `cc-api.joemobetta.com`).

---

## For the developer — what is in `laptop/`

| File | What it does |
|---|---|
| `Setup.bat`, `setup.ps1` | One-click installer and repair tool. Safe to run again. |
| `server/app.py` | Local HTTP server on `127.0.0.1:8765`. Queue of jobs, `/health`, `/api/photo`, `/api/sprite`, `/api/jobs/<id>`, `/api/result/<id>.glb`. Checks the shared key and the site origin. |
| `server/infer.py` | TripoSR inference (low settings), background cut-out with rembg, mesh orientation and scaling, UV unwrap with xatlas, texture bake, GLB export with embedded PNG texture. |
| `triposr/tsr/models/isosurface.py` | Windows patch for TripoSR: uses PyMCubes instead of building `torchmcubes`, so no Visual Studio or CUDA toolkit is needed. Setup.bat downloads the rest of the TripoSR code (MIT, (c) Stability AI and Tripo AI) from a fixed version and applies this patch. |
| `cc-config.json` | Public settings shared with the website: API key, hostname, port. |
| `server/requirements.txt` | Pinned Python packages. |
