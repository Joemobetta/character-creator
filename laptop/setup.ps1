# ============================================================================
#  setup.ps1 - one-click setup for the Character Builder 3D laptop server.
#  Installs Python 3.11, PyTorch (CUDA 11.8), the TripoSR packages, downloads
#  the model weights, installs cloudflared, writes the config, and registers
#  two auto-start items:
#     - scheduled task "CharacterCreator3D-Server" (the local 3D server)
#     - Windows service "cloudflared" (the secure Cloudflare tunnel)
#  Safe to run again: it skips what is already installed and repairs the rest.
# ============================================================================

param([switch]$NoPause)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$Root = 'C:\CharacterCreator3D'
$Here = $PSScriptRoot
$RawBase = 'https://raw.githubusercontent.com/Joemobetta/character-creator/main/laptop'
$ModelUrl = 'https://huggingface.co/stabilityai/TripoSR/resolve/main/model.ckpt'
$ConfigUrl = 'https://huggingface.co/stabilityai/TripoSR/resolve/main/config.yaml'
$PythonUrl = 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-amd64.exe'
$CloudflaredUrl = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'

function Say($msg, $color = 'White') { Write-Host $msg -ForegroundColor $color }
function Step($msg) { Say ''; Say "== $msg" 'Cyan' }
function Fail($msg) {
  Say ''
  Say 'SETUP STOPPED' 'Red'
  Say $msg 'Red'
  Say 'Fix the problem above, then run Setup.bat again. Nothing else on the laptop was changed.' 'Yellow'
  if (-not $NoPause) { Read-Host 'Press Enter to close' }
  exit 1
}

function Has-Curl { return [bool](Get-Command curl.exe -ErrorAction SilentlyContinue) }

function Get-File($url, $dest) {
  try {
    if (Has-Curl) {
      if (Test-Path $dest) { & curl.exe -L --fail --silent --show-error -C - -o $dest $url }
      else { & curl.exe -L --fail --silent --show-error -o $dest $url }
      return ($LASTEXITCODE -eq 0)
    }
    Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
    return $true
  } catch {
    return $false
  }
}

function Find-Python {
  $cands = @(
    'C:\Program Files\Python311\python.exe',
    (Join-Path $env:ProgramFiles 'Python311\python.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python311\python.exe'),
    (Join-Path $env:ProgramFiles 'Python311-32\python.exe')
  )
  foreach ($c in $cands) { if ($c -and (Test-Path $c)) { return $c } }
  $found = $null
  try { $found = & py -3.11 -c "import sys;print(sys.executable)" 2>$null } catch { $found = $null }
  if ($found -and (Test-Path $found.Trim())) { return $found.Trim() }
  return $null
}

# ---------------------------------------------------------------------------
Say 'Character Builder - 3D laptop setup (Photo to 3D and Sprite to 3D)' 'White'
Say 'This installs the open TripoSR model on this laptop. No credits, no cloud 3D service.' 'DarkGray'

$id = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($id)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Fail 'This setup needs administrator rights. Right-click Setup.bat and choose "Run as administrator".'
}

# --- 1. Tunnel token -------------------------------------------------------
Step '1 of 8  Cloudflare tunnel token'
$token = ''
$tokenFile = Join-Path $Here 'tunnel-token.txt'
if (Test-Path $tokenFile) { $token = (Get-Content $tokenFile -Raw).Trim() }
if (-not $token) {
  Say 'You need the tunnel token from the Cloudflare dashboard (the steps are in LAPTOP_SETUP.md).' 'Yellow'
  Say 'It is one long line that starts with eyJ. Right-click in this window to paste it.' 'DarkGray'
  $token = (Read-Host 'Paste the tunnel token here').Trim()
}
if ($token.Length -lt 60) {
  Fail 'No tunnel token was entered. Open LAPTOP_SETUP.md, do the Cloudflare tunnel steps (about 2 minutes), copy the token, then run Setup.bat again.'
}
Say 'Tunnel token received.' 'Green'

# --- 2. App files ----------------------------------------------------------
Step '2 of 8  Copying the server files'
New-Item -ItemType Directory -Force -Path $Root, (Join-Path $Root 'app'), (Join-Path $Root 'bin'), (Join-Path $Root 'models\triposr'), (Join-Path $Root 'logs') | Out-Null
$srcServer = Join-Path $Here 'server'
New-Item -ItemType Directory -Force -Path (Join-Path $Root 'app\server') | Out-Null
if (Test-Path (Join-Path $srcServer 'app.py')) {
  Copy-Item (Join-Path $srcServer '*') (Join-Path $Root 'app\server') -Recurse -Force
  Copy-Item (Join-Path $Here 'cc-config.json') (Join-Path $Root 'app\cc-config.json') -Force
  Say 'Copied server files from this folder.'
} else {
  Say 'Downloading the server files from GitHub...'
  $zip = Join-Path $env:TEMP 'cc3d-main.zip'
  $dir = Join-Path $env:TEMP 'cc3d-main'
  if (Test-Path $zip) { Remove-Item $zip -Force }
  if (-not (Get-File 'https://github.com/Joemobetta/character-creator/archive/refs/heads/main.zip' $zip)) {
    Fail 'Could not download the server files. Check the internet connection and run Setup.bat again.'
  }
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $dir -Force
  $lap = Get-ChildItem $dir -Directory | Select-Object -First 1
  Copy-Item (Join-Path $lap.FullName 'laptop\server\*') (Join-Path $Root 'app\server') -Recurse -Force
  Copy-Item (Join-Path $lap.FullName 'laptop\cc-config.json') (Join-Path $Root 'app\cc-config.json') -Force
  Say 'Server files ready.'
}

# TripoSR model code from a fixed version, plus the Windows patch (PyMCubes).
$TripoCommit = '107cefdc244c39106fa830359024f6a2f1c78871'
$marker = Join-Path $Root 'app\triposr\TSR_COMMIT.txt'
$cur = ''
if (Test-Path $marker) { $cur = (Get-Content $marker -Raw).Trim() }
if ($cur -ne $TripoCommit -or -not (Test-Path (Join-Path $Root 'app\triposr\tsr\system.py'))) {
  Say 'Downloading the TripoSR model code...'
  $tzip = Join-Path $env:TEMP 'triposr-src.zip'
  $tdir = Join-Path $env:TEMP 'triposr-src'
  if (Test-Path $tzip) { Remove-Item $tzip -Force }
  if (-not (Get-File "https://github.com/VAST-AI-Research/TripoSR/archive/$TripoCommit.zip" $tzip)) {
    Fail 'Could not download the TripoSR model code from GitHub. Check the internet connection and run Setup.bat again.'
  }
  if (Test-Path $tdir) { Remove-Item $tdir -Recurse -Force }
  Expand-Archive -Path $tzip -DestinationPath $tdir -Force
  $troot = Get-ChildItem $tdir -Directory | Select-Object -First 1
  New-Item -ItemType Directory -Force -Path (Join-Path $Root 'app\triposr') | Out-Null
  if (Test-Path (Join-Path $Root 'app\triposr\tsr')) { Remove-Item (Join-Path $Root 'app\triposr\tsr') -Recurse -Force }
  Copy-Item (Join-Path $troot.FullName 'tsr') (Join-Path $Root 'app\triposr') -Recurse -Force
  Copy-Item (Join-Path $troot.FullName 'LICENSE') (Join-Path $Root 'app\triposr\LICENSE') -Force
  Remove-Item (Join-Path $Root 'app\triposr\tsr\bake_texture.py') -Force -ErrorAction SilentlyContinue
  Set-Content -Path $marker -Value $TripoCommit -Encoding ASCII
}
$patch = Join-Path $Here 'triposr\tsr\models\isosurface.py'
if (Test-Path $patch) {
  Copy-Item $patch (Join-Path $Root 'app\triposr\tsr\models\isosurface.py') -Force
} elseif (-not (Get-File "$RawBase/triposr/tsr/models/isosurface.py" (Join-Path $Root 'app\triposr\tsr\models\isosurface.py'))) {
  Fail 'Could not download the Windows patch file for the model. Check the internet connection and run Setup.bat again.'
}
Say 'Model code ready.'

$cfg = Get-Content (Join-Path $Root 'app\cc-config.json') -Raw | ConvertFrom-Json
if (-not $cfg.apiKey -or -not $cfg.port) { Fail 'cc-config.json is missing or empty. Download the repository again.' }

# --- 3. Python 3.11 --------------------------------------------------------
Step '3 of 8  Python 3.11'
$py = Find-Python
if (-not $py) {
  Say 'Python 3.11 was not found. Downloading and installing it now (about 1 minute)...' 'Yellow'
  $exe = Join-Path $env:TEMP 'python-3.11.9-amd64.exe'
  if (-not (Get-File $PythonUrl $exe)) { Fail 'Could not download Python from python.org. Check the internet connection and run Setup.bat again.' }
  $pyArgs = '/quiet InstallAllUsers=1 PrependPath=1 Include_launcher=1 Include_test=0 Include_doc=0'
  Start-Process -FilePath $exe -ArgumentList $pyArgs -Wait
  $py = Find-Python
  if (-not $py) { Fail 'Python was installed but could not be found. Restart the laptop and run Setup.bat again.' }
}
Say "Python: $py" 'Green'

$venvDir = Join-Path $Root 'venv'
$venvPy = Join-Path $venvDir 'Scripts\python.exe'
if (-not (Test-Path $venvPy)) {
  Say 'Creating the Python environment...'
  & $py -m venv $venvDir
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $venvPy)) { Fail 'Could not create the Python environment.' }
}

# --- 4. PyTorch (CUDA 11.8) ------------------------------------------------
Step '4 of 8  PyTorch with CUDA 11.8 (about 2.5 GB, this is the long step)'
& $venvPy -m pip install --upgrade pip setuptools wheel --quiet
& $venvPy -m pip install torch==2.1.2+cu118 torchvision==0.16.2+cu118 --index-url https://download.pytorch.org/whl/cu118
if ($LASTEXITCODE -ne 0) { Fail 'PyTorch failed to install. Check the internet connection and run Setup.bat again.' }
$gpu = & $venvPy -c "import torch; print('YES' if torch.cuda.is_available() else 'NO'); print(torch.cuda.get_device_name(0) if torch.cuda.is_available() else '')" 2>$null
if ($gpu -and $gpu[0] -eq 'YES') { Say "Video card ready: $($gpu[1])" 'Green' }
else { Say 'WARNING: CUDA was not found. The model will still run, but much slower on the processor.' 'Yellow' }

# --- 5. Other packages -----------------------------------------------------
Step '5 of 8  TripoSR packages (texture tools, background cut-out)'
& $venvPy -m pip install -r (Join-Path $Root 'app\server\requirements.txt')
if ($LASTEXITCODE -ne 0) { Fail 'Some Python packages failed to install. Check the internet connection and run Setup.bat again.' }
Say 'Packages ready.' 'Green'

# --- 6. Model weights ------------------------------------------------------
Step '6 of 8  Model weights (about 1.7 GB, downloaded once)'
$weights = Join-Path $Root 'models\triposr'
$ckpt = Join-Path $weights 'model.ckpt'
if (-not (Test-Path (Join-Path $weights 'config.yaml'))) {
  if (-not (Get-File $ConfigUrl (Join-Path $weights 'config.yaml'))) { Fail 'Could not download config.yaml from huggingface.co. Check the internet connection and run Setup.bat again.' }
}
if ((Test-Path $ckpt) -and ((Get-Item $ckpt).Length -lt 1500000000)) { Remove-Item $ckpt -Force }
if (-not (Test-Path $ckpt)) {
  Say 'Downloading model.ckpt (1.7 GB). You can leave this window open; it continues if the connection drops.' 'Yellow'
  if (-not (Get-File $ModelUrl $ckpt)) {
    if (Has-Curl) { & curl.exe -L --fail -C - -o $ckpt $ModelUrl }
  }
}
if (-not (Test-Path $ckpt) -or ((Get-Item $ckpt).Length -lt 1500000000)) {
  Fail 'The model file did not finish downloading. Run Setup.bat again; it resumes the download.'
}
Say 'Model weights ready.' 'Green'

$env:HF_HOME = Join-Path $Root 'models\hf'
$env:U2NET_HOME = Join-Path $Root 'models\u2net'
$env:TORCH_HOME = Join-Path $Root 'models\torch'
Say 'Downloading the small helper files (image encoder config and background cut-out)...'
& $venvPy -c "from huggingface_hub import hf_hub_download; hf_hub_download('facebook/dino-vitb16','config.json'); print('encoder config ok')"
if ($LASTEXITCODE -ne 0) { Say 'WARNING: the encoder config did not download now. It will try again on the first model.' 'Yellow' }
& $venvPy -c "import rembg; rembg.new_session('u2net'); print('cut-out ok')"
if ($LASTEXITCODE -ne 0) { Say 'WARNING: background cut-out is not ready. Photos will be used without a cut-out.' 'Yellow' }

# --- 7. cloudflared --------------------------------------------------------
Step '7 of 8  Cloudflare tunnel program'
$cf = Join-Path $Root 'bin\cloudflared.exe'
if (-not (Test-Path $cf)) {
  if (-not (Get-File $CloudflaredUrl $cf)) { Fail 'Could not download cloudflared. Check the internet connection and run Setup.bat again.' }
}
Say 'cloudflared ready.' 'Green'

# --- 8. Config, auto-start and launch --------------------------------------
Step '8 of 8  Auto-start on boot, then start everything'
$conf = @{
  apiKey = $cfg.apiKey
  port = [int]$cfg.port
  hostname = $cfg.hostname
} | ConvertTo-Json
Set-Content -Path (Join-Path $Root 'config.json') -Value $conf -Encoding UTF8

$runCmd = Join-Path $Root 'run-server.cmd'
$cmdLines = @(
  '@echo off',
  "if not exist `"$Root\logs`" mkdir `"$Root\logs`"",
  "`"$venvPy`" `"$Root\app\server\app.py`" >> `"$Root\logs\server.log`" 2>&1"
)
Set-Content -Path $runCmd -Value $cmdLines -Encoding ASCII

schtasks /Create /F /TN 'CharacterCreator3D-Server' /SC ONSTART /RU SYSTEM /RL HIGHEST /TR "`"$runCmd`"" | Out-Null
if ($LASTEXITCODE -ne 0) { Fail 'Could not register the auto-start task for the server.' }
Say 'Server auto-start registered (task: CharacterCreator3D-Server).' 'Green'

$svc = Get-Service -Name 'cloudflared' -ErrorAction SilentlyContinue
if ($svc) {
  & $cf service uninstall | Out-Null
  Start-Sleep -Seconds 2
}
& $cf service install $token
if ($LASTEXITCODE -ne 0) { Say 'WARNING: the tunnel service could not be installed. Check that the tunnel token is correct.' 'Yellow' }
else {
  Start-Sleep -Seconds 2
  try { Start-Service -Name 'cloudflared' -ErrorAction Stop; Say 'Tunnel service started (auto-start on boot).' 'Green' } catch { Say 'WARNING: the tunnel service is installed but did not start. It starts at the next boot.' 'Yellow' }
}

Say ''
Say 'Starting the local 3D server and checking it...'
schtasks /Run /TN 'CharacterCreator3D-Server' | Out-Null
$local_ok = $false
for ($i = 0; $i -lt 45; $i++) {
  Start-Sleep -Seconds 2
  try {
    $r = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/health' -TimeoutSec 3
    if ($r.ok) { $local_ok = $true; break }
  } catch { }
}
if (-not $local_ok) {
  Say 'The server did not answer on http://127.0.0.1:8765 yet. Look at C:\CharacterCreator3D\logs\server.log for the reason.' 'Yellow'
  Say 'Often this is another program using port 8765, or a firewall blocking Python. You can run Setup.bat again.' 'Yellow'
} else {
  Say 'Local server is running: http://127.0.0.1:8765' 'Green'
  Say 'The model is still loading on the video card; the first model takes a little longer.' 'DarkGray'
}

$public_ok = $false
$healthUrl = "https://$($cfg.hostname)/health"
for ($i = 0; $i -lt 20; $i++) {
  try {
    $p = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 4
    if ($p.service -eq 'cc-laptop-3d') { $public_ok = $true; break }
  } catch { Start-Sleep -Seconds 3 }
}
Say ''
if ($public_ok) {
  Say 'ALL DONE' 'Green'
  Say "The website can now reach this laptop at $($cfg.hostname)." 'Green'
  Say 'Turn the laptop off and on again whenever you like: everything starts by itself.' 'White'
  try { Start-Process 'https://character-creator-5fm.pages.dev' } catch { }
} else {
  Say 'LOCAL PART DONE - PUBLIC ADDRESS NOT READY YET' 'Yellow'
  Say "The server runs on this laptop, but $healthUrl did not answer." 'Yellow'
  Say 'Check in the Cloudflare dashboard (one.dash.cloudflare.com):' 'White'
  Say '  Networks > Tunnels > cc-laptop-3d > Configure > Public hostname' 'White'
  Say "  Subdomain: cc-api   Domain: joemobetta.com   Service: HTTP   URL: localhost:8765" 'White'
  Say 'Then run Setup.bat again, or just wait a minute and open https://character-creator-5fm.pages.dev' 'White'
}

if (-not $NoPause) { Read-Host 'Press Enter to close' }
