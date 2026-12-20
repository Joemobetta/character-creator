"""Local 3D server for the Character Builder (Photo to 3D / Sprite to 3D).

Runs on Joseph's laptop and listens on 127.0.0.1 only. The public site reaches
it through a secure Cloudflare tunnel (no router port is opened). Every call
must carry the shared key in the X-CC-Key header.

Endpoints
  GET  /health                 -> service status (no key needed)
  POST /api/photo  {images}    -> {"job_id": "..."}
  POST /api/sprite {images}    -> {"job_id": "..."}
  GET  /api/jobs/<id>          -> {"status", "progress", "message"}
  GET  /api/result/<id>.glb    -> the finished model
"""

import hmac
import json
import os
import queue
import re
import sys
import threading
import time
import traceback
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP_DIR = os.path.dirname(os.path.abspath(__file__))
APP_ROOT = os.path.dirname(APP_DIR)  # ...\app  (holds triposr\ and server\)
HOME = os.environ.get("CC_HOME") or os.path.dirname(APP_ROOT)  # ...\CharacterCreator3D

sys.path.insert(0, APP_DIR)
import infer  # noqa: E402

SERVICE_NAME = "cc-laptop-3d"
VERSION = "1.0.0"

DEFAULT_CONFIG = {
    "apiKey": "",
    "port": 8765,
    "hostname": "cc-api.joemobetta.com",
}


def load_config():
    cfg = dict(DEFAULT_CONFIG)
    path = os.path.join(HOME, "config.json")
    try:
        with open(path, "r", encoding="utf-8") as fh:
            cfg.update(json.load(fh))
    except Exception:
        pass
    if os.environ.get("CC_API_KEY"):
        cfg["apiKey"] = os.environ["CC_API_KEY"]
    if os.environ.get("CC_PORT"):
        cfg["port"] = int(os.environ["CC_PORT"])
    return cfg


CONFIG = load_config()
API_KEY = str(CONFIG.get("apiKey") or "")
PORT = int(CONFIG.get("port") or 8765)
MAX_BODY = 28 * 1024 * 1024
MAX_QUEUE = 3
JOB_TTL = 60 * 60  # seconds a finished model stays available

ALLOWED_ORIGIN = re.compile(
    r"^https://([a-z0-9-]+\.)?character-creator-5fm\.pages\.dev$|^http://(localhost|127\.0\.0\.1)(:\d+)?$"
)

jobs = {}
jobs_lock = threading.Lock()
job_queue = queue.Queue()
holder = infer.ModelHolder(APP_ROOT, HOME)


def log(*parts):
    print(time.strftime("%H:%M:%S"), *parts, flush=True)


def cleanup_jobs():
    now = time.time()
    with jobs_lock:
        dead = [jid for jid, job in jobs.items() if job.get("finished") and now - job["finished"] > JOB_TTL]
        for jid in dead:
            jobs.pop(jid, None)


def update_job(job, pct, message):
    job["progress"] = int(pct)
    job["message"] = message


def clean_error(exc):
    text = str(exc) or exc.__class__.__name__
    low = text.lower()
    if "out of memory" in low:
        return "The video card ran out of memory. Close games or other 3D apps on the laptop, wait a few seconds and try again."
    if isinstance(exc, ValueError):
        return text
    if "model file is missing" in low or "pymcubes" in low or "the 3d model is not loaded" in low:
        return text
    return "The laptop could not build this model (" + text[:160] + "). Try another picture with a plain background."


def worker_loop():
    while True:
        job_id = job_queue.get()
        with jobs_lock:
            job = jobs.get(job_id)
        if not job:
            continue
        job["status"] = "running"
        update_job(job, 4, "Starting on the laptop…")
        log("job", job_id[:8], job["kind"], "start")
        try:
            glb = infer.generate(holder, job["kind"], job["images"], lambda p, m: update_job(job, p, m))
            job["glb"] = glb
            job["status"] = "done"
            job["progress"] = 100
            job["message"] = "Done. The model is ready."
            log("job", job_id[:8], "done", f"{len(glb) // 1024} KB")
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            job["status"] = "error"
            job["message"] = clean_error(exc)
            log("job", job_id[:8], "error:", exc)
        finally:
            job["images"] = None
            job["finished"] = time.time()


class Handler(BaseHTTPRequestHandler):
    server_version = "CC3D/" + VERSION
    protocol_version = "HTTP/1.1"

    # -- helpers ----------------------------------------------------------

    def log_message(self, fmt, *args):  # keep the log quiet and tidy
        return

    def origin(self):
        return self.headers.get("Origin", "")

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.cors()
        self.end_headers()
        self.wfile.write(body)

    def cors(self):
        org = self.origin()
        if org and ALLOWED_ORIGIN.match(org):
            self.send_header("Access-Control-Allow-Origin", org)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-CC-Key")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Max-Age", "600")

    def authorized(self):
        got = self.headers.get("X-CC-Key", "")
        return bool(API_KEY) and hmac.compare_digest(got.encode("utf-8"), API_KEY.encode("utf-8"))

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0:
            return None, "Empty request."
        if length > MAX_BODY:
            return None, "TOO_BIG"
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8")), None
        except Exception:
            return None, "The request was not valid JSON."

    # -- routes -----------------------------------------------------------

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            cleanup_jobs()
            with jobs_lock:
                queued = sum(1 for j in jobs.values() if j["status"] == "queued")
                busy = any(j["status"] == "running" for j in jobs.values())
            payload = {
                "ok": True,
                "service": SERVICE_NAME,
                "version": VERSION,
                "busy": busy,
                "queued": queued,
            }
            payload.update(holder.info())
            return self.send_json(200, payload)

        if not self.authorized():
            return self.send_json(401, {"message": "Missing or wrong key."})

        m = re.match(r"^/api/jobs/([a-f0-9-]+)$", path)
        if m:
            cleanup_jobs()
            with jobs_lock:
                job = jobs.get(m.group(1))
            if not job:
                return self.send_json(404, {"message": "Job not found."})
            return self.send_json(200, {
                "status": job["status"],
                "progress": job["progress"],
                "message": job["message"],
            })

        m = re.match(r"^/api/result/([a-f0-9-]+)\.glb$", path)
        if m:
            with jobs_lock:
                job = jobs.get(m.group(1))
            if not job or job["status"] != "done" or not job.get("glb"):
                return self.send_json(404, {"message": "Result is not ready."})
            body = job["glb"]
            self.send_response(200)
            self.send_header("Content-Type", "model/gltf-binary")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Content-Disposition", f'attachment; filename="{m.group(1)[:8]}.glb"')
            self.send_header("Cache-Control", "no-store")
            self.cors()
            self.end_headers()
            self.wfile.write(body)
            return

        return self.send_json(404, {"message": "Not found."})

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path not in ("/api/photo", "/api/sprite"):
            return self.send_json(404, {"message": "Not found."})
        if not self.authorized():
            return self.send_json(401, {"message": "Missing or wrong key."})

        cleanup_jobs()
        with jobs_lock:
            waiting = sum(1 for j in jobs.values() if j["status"] in ("queued", "running"))
        if waiting >= MAX_QUEUE:
            return self.send_json(429, {"message": "The laptop is busy with other models. Try again in a minute."})

        data, err = self.read_json()
        if err == "TOO_BIG":
            return self.send_json(413, {"message": "That picture is too big."})
        if err:
            return self.send_json(400, {"message": err})
        images = data.get("images") if isinstance(data, dict) else None
        if not isinstance(images, list) or not images or not isinstance(images[0], str):
            return self.send_json(400, {"message": "No picture was sent."})

        job_id = str(uuid.uuid4())
        job = {
            "id": job_id,
            "kind": "photo" if path == "/api/photo" else "sprite",
            "images": [images[0]],  # the light model uses the first picture
            "status": "queued",
            "progress": 2,
            "message": "In line on the laptop…",
            "created": time.time(),
            "finished": None,
            "glb": None,
        }
        with jobs_lock:
            jobs[job_id] = job
        job_queue.put(job_id)
        log("queued", job_id[:8], job["kind"], "waiting:", waiting)
        return self.send_json(200, {"job_id": job_id, "queued": waiting})


def main():
    log(f"Character Creator local 3D server v{VERSION}")
    log("home:", HOME)
    log("key set:", bool(API_KEY), "| allowed site: character-creator-5fm.pages.dev")
    if not API_KEY:
        log("WARNING: no apiKey in config.json, all API calls will be refused.")

    threading.Thread(target=worker_loop, name="worker", daemon=True).start()

    def load_model():
        try:
            holder.load()
        except Exception as exc:  # noqa: BLE001
            log("model load error:", exc)

    threading.Thread(target=load_model, name="model-load", daemon=True).start()

    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server.daemon_threads = True
    log(f"listening on http://127.0.0.1:{PORT}  (public: https://{CONFIG.get('hostname')})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
