"""
Tónica — servidor de traducción de letras (Argos Translate, libre y sin APIs de pago).

Endpoints:
  GET    /            estado del servidor
  POST   /translate   {lines, source, target} → {lines}

Variables de entorno:
  TONICA_TOKEN        clave de acceso (recomendada si el servidor es público)
  TONICA_ORIGINS      orígenes permitidos para CORS, separados por coma (por defecto *)
  TONICA_FAKE=1       modo demostración: «traduce» marcando las líneas, para probar la conexión
"""
import os
import types
from typing import List, Optional

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

TOKEN = os.environ.get("TONICA_TOKEN", "").strip()
FAKE = os.environ.get("TONICA_FAKE") == "1"

app = FastAPI(title="Tónica server", version="2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.environ.get("TONICA_ORIGINS", "*").split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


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
        "translate": translator_available() or FAKE,
        "demo": FAKE,
        "auth": bool(TOKEN),
    }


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
