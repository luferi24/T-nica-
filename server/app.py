"""
Tónica — servidor de separación de pistas (Demucs) y traducción de letras (Argos Translate).

Endpoints:
  GET    /                         estado del servidor
  POST   /separate                 sube un audio (multipart: file, model) → {job_id}
  GET    /jobs/{id}                estado: queued | processing | done | error
  GET    /jobs/{id}/stems/{name}   descarga una pista en MP3
  DELETE /jobs/{id}                borra el trabajo
  POST   /translate                {lines, source, target} → {lines}
  POST   /identify                 fragmento de audio (multipart: file) → resultado de AudD

Variables de entorno:
  TONICA_TOKEN        clave de acceso (recomendada si el servidor es público)
  TONICA_ORIGINS      orígenes permitidos para CORS, separados por coma (por defecto *)
  TONICA_MAX_MB       tamaño máximo de archivo (60)
  TONICA_MAX_MINUTES  duración máxima en minutos (12)
  TONICA_FAKE=1       modo demostración: separa con filtros (sin IA) para probar la app
  AUDD_TOKEN          clave de AudD para reconocer canciones (opcional)
"""
import os
import queue
import shutil
import subprocess
import threading
import time
import types
import uuid
from pathlib import Path
from typing import List, Optional

import numpy as np
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

DATA = Path(os.environ.get("TONICA_DATA", "/tmp/tonica"))
DATA.mkdir(parents=True, exist_ok=True)
TOKEN = os.environ.get("TONICA_TOKEN", "").strip()
FAKE = os.environ.get("TONICA_FAKE") == "1"
MAX_MB = int(os.environ.get("TONICA_MAX_MB", "60"))
MAX_MIN = float(os.environ.get("TONICA_MAX_MINUTES", "12"))
JOB_TTL = 3 * 3600
SR = 44100
MODELS = ["htdemucs", "htdemucs_6s"]

app = FastAPI(title="Tónica server", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("TONICA_ORIGINS", "*").split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)

jobs = {}
work = queue.Queue()
lock = threading.Lock()


def check(token: Optional[str]):
    if TOKEN and token != TOKEN:
        raise HTTPException(401, "Clave de acceso incorrecta")


def translator_available() -> bool:
    try:
        import argostranslate.translate  # noqa: F401
        return True
    except Exception:
        return False


@app.get("/")
def info():
    return {
        "ok": True,
        "name": "tonica-server",
        "separation": True,
        "translate": translator_available(),
        "models": MODELS,
        "demo": FAKE,
        "auth": bool(TOKEN),
        "queue": work.qsize(),
        "identify": bool(os.environ.get("AUDD_TOKEN", "").strip()),
    }


@app.post("/separate")
async def separate(file: UploadFile = File(...), model: str = Form("htdemucs"), x_tonica_token: Optional[str] = Header(default=None)):
    check(x_tonica_token)
    if model not in MODELS:
        model = "htdemucs"
    jid = uuid.uuid4().hex[:12]
    d = DATA / jid
    d.mkdir(parents=True)
    suffix = Path(file.filename or "audio").suffix.lower()[:6] or ".bin"
    src = d / ("input" + suffix)
    size = 0
    with open(src, "wb") as f:
        while True:
            chunk = await file.read(1 << 20)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_MB * 1024 * 1024:
                f.close()
                shutil.rmtree(d, ignore_errors=True)
                raise HTTPException(413, f"El archivo supera {MAX_MB} MB")
            f.write(chunk)
    with lock:
        jobs[jid] = {"status": "queued", "progress": 0.0, "stems": [], "error": None, "created": time.time(), "model": model}
    work.put(jid)
    return {"job_id": jid}


@app.get("/jobs/{jid}")
def job_status(jid: str, x_tonica_token: Optional[str] = Header(default=None)):
    check(x_tonica_token)
    j = jobs.get(jid)
    if not j:
        raise HTTPException(404, "Trabajo no encontrado (quizá el servidor se reinició)")
    out = {k: j[k] for k in ("status", "progress", "stems", "error", "model")}
    if j["status"] == "queued":
        out["position"] = list(work.queue).index(jid) + 1 if jid in list(work.queue) else 1
    return out


@app.get("/jobs/{jid}/stems/{name}")
def get_stem(jid: str, name: str, x_tonica_token: Optional[str] = Header(default=None)):
    check(x_tonica_token)
    if not name.isalnum():
        raise HTTPException(400, "Nombre inválido")
    p = DATA / jid / "stems" / f"{name}.mp3"
    if not p.exists():
        raise HTTPException(404, "Pista no encontrada")
    return FileResponse(p, media_type="audio/mpeg", filename=f"{name}.mp3")


@app.delete("/jobs/{jid}")
def delete_job(jid: str, x_tonica_token: Optional[str] = Header(default=None)):
    check(x_tonica_token)
    with lock:
        jobs.pop(jid, None)
    shutil.rmtree(DATA / jid, ignore_errors=True)
    return {"ok": True}


# ---------------------------------------------------------------- audio
def decode(path: Path) -> np.ndarray:
    """Decodifica cualquier formato con ffmpeg → float32 (2, n) a 44,1 kHz."""
    cmd = ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).T.copy()


def encode_mp3(wav: np.ndarray, out: Path, bitrate: str = "192k"):
    wav = np.clip(wav, -1, 1).astype(np.float32)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", str(wav.shape[0]), "-ar", str(SR), "-i", "-", "-b:a", bitrate, str(out)]
    subprocess.run(cmd, input=wav.T.tobytes(), check=True)


def fake_separate(wav: np.ndarray, model: str, set_progress):
    """Modo demostración: filtros simples (no es IA), para probar la app sin Demucs."""
    from numpy.fft import irfft, rfft
    n = wav.shape[1]
    mid, side = (wav[0] + wav[1]) / 2, (wav[0] - wav[1]) / 2
    f = np.fft.rfftfreq(n, 1 / SR)
    M = rfft(mid)
    band = lambda lo, hi: irfft(M * ((f >= lo) & (f < hi)), n)
    set_progress(0.4)
    stems = {
        "vocals": band(200, 4000),
        "bass": band(0, 200),
        "drums": band(4000, 20000),
        "other": side,
    }
    if model == "htdemucs_6s":
        stems["guitar"] = side * 0.6
        stems["piano"] = band(250, 2000) * 0.3
    set_progress(0.9)
    return {k: np.stack([v, v]) if k != "other" else np.stack([v, -v]) for k, v in stems.items()}


_models = {}


def demucs_separate(wav: np.ndarray, model_name: str, set_progress):
    import torch
    import demucs.apply as dapply
    from demucs.apply import apply_model
    from demucs.pretrained import get_model

    torch.set_num_threads(max(1, os.cpu_count() or 1))
    if model_name not in _models:
        m = get_model(model_name)
        m.eval()
        _models[model_name] = m
    model = _models[model_name]

    class Tq:  # sustituye a tqdm para informar el progreso real
        def __init__(self, iterable=None, **kw):
            self.items = list(iterable) if iterable is not None else []

        def __iter__(self):
            total = max(1, len(self.items))
            for i, x in enumerate(self.items):
                set_progress(0.05 + 0.85 * i / total)
                yield x

    dapply.tqdm = types.SimpleNamespace(tqdm=Tq)
    t = torch.from_numpy(wav)
    ref = t.mean(0)
    mean, std = ref.mean(), ref.std() + 1e-8
    t = (t - mean) / std
    device = "cuda" if torch.cuda.is_available() else "cpu"
    with torch.no_grad():
        sources = apply_model(model, t[None], device=device, shifts=1, split=True, overlap=0.25, progress=True)[0]
    sources = sources * std + mean
    return {name: sources[i].cpu().numpy() for i, name in enumerate(model.sources)}


def process(jid: str):
    j = jobs.get(jid)
    if not j:
        return
    d = DATA / jid
    def set_progress(p):
        j["progress"] = round(float(p), 3)
    try:
        j["status"] = "processing"
        src = next(d.glob("input*"))
        wav = decode(src)
        if wav.shape[1] / SR > MAX_MIN * 60:
            raise ValueError(f"La canción dura más de {MAX_MIN:g} minutos")
        set_progress(0.03)
        stems = fake_separate(wav, j["model"], set_progress) if FAKE else demucs_separate(wav, j["model"], set_progress)
        out = d / "stems"
        out.mkdir(exist_ok=True)
        names = []
        for name, data in stems.items():
            encode_mp3(data, out / f"{name}.mp3")
            names.append(name)
        src.unlink(missing_ok=True)
        j.update(status="done", progress=1.0, stems=names)
    except Exception as e:  # noqa: BLE001
        j.update(status="error", error=str(e)[:300])


def worker():
    while True:
        jid = work.get()
        try:
            process(jid)
        finally:
            work.task_done()


def janitor():
    while True:
        time.sleep(600)
        now = time.time()
        for jid, j in list(jobs.items()):
            if now - j["created"] > JOB_TTL:
                jobs.pop(jid, None)
                shutil.rmtree(DATA / jid, ignore_errors=True)


threading.Thread(target=worker, daemon=True).start()
threading.Thread(target=janitor, daemon=True).start()


# ---------------------------------------------------------------- traducción
class TranslateIn(BaseModel):
    lines: List[str]
    source: str
    target: str


def get_translation(src: str, tgt: str):
    from argostranslate import translate
    langs = {l.code: l for l in translate.get_installed_languages()}
    if src not in langs or tgt not in langs:
        return None
    t = langs[src].get_translation(langs[tgt])
    if t is None and "en" in langs and src != "en" and tgt != "en":
        a, b = langs[src].get_translation(langs["en"]), langs["en"].get_translation(langs[tgt])
        if a and b:
            return types.SimpleNamespace(translate=lambda s: b.translate(a.translate(s)))
    return t


@app.post("/translate")
def translate_lines(body: TranslateIn, x_tonica_token: Optional[str] = Header(default=None)):
    check(x_tonica_token)
    if len(body.lines) > 400:
        raise HTTPException(413, "Demasiadas líneas")
    if FAKE and not translator_available():
        return {"lines": [f"[{body.target}] {l}" if l.strip() else "" for l in body.lines]}
    if not translator_available():
        raise HTTPException(501, "Argos Translate no está instalado en el servidor")
    t = get_translation(body.source, body.target)
    if t is None:
        raise HTTPException(400, f"Par de idiomas no instalado: {body.source} → {body.target}")
    return {"lines": [t.translate(l) if l.strip() else "" for l in body.lines]}


# ---------- Reconocer canciones (reenvía el fragmento a AudD con la clave del servidor) ----------
@app.post("/identify")
async def identify(file: UploadFile = File(...), x_tonica_token: Optional[str] = Header(default=None)):
    check(x_tonica_token)
    token = os.environ.get("AUDD_TOKEN", "").strip()
    if not token:
        raise HTTPException(501, "El servidor no tiene AUDD_TOKEN configurado")
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "Fragmento demasiado grande")
    import json
    import urllib.request
    boundary = "----tonica" + uuid.uuid4().hex
    parts = []
    for name, value in (("api_token", token), ("return", "apple_music,spotify")):
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="fragmento.wav"\r\nContent-Type: audio/wav\r\n\r\n'.encode() + data + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    req = urllib.request.Request("https://api.audd.io/", data=b"".join(parts), headers={"Content-Type": f"multipart/form-data; boundary={boundary}"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"No se pudo consultar AudD: {e}")
