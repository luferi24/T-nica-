---
title: Tónica Server
emoji: 🎵
colorFrom: red
colorTo: pink
sdk: docker
app_port: 7860
pinned: false
---

# Servidor de Tónica

Traduce letras de canciones con **Argos Translate** (libre, licencia MIT, sin APIs de pago).
Es opcional: sin servidor, Tónica traduce con el servicio en línea gratuito MyMemory.

La app Tónica se conecta a este servidor desde **Ajustes › Servidor de traducción**.

## Opción 1: Hugging Face Spaces (gratis, recomendado)

1. Crea una cuenta en https://huggingface.co.
2. **Spaces › Create new Space** → nombre `tonica`, SDK **Docker**, hardware **CPU basic (gratis)**.
3. Sube estos archivos (`app.py`, `setup_models.py`, `requirements.txt`, `Dockerfile`, `README.md`) con **Files › Add file › Upload files**.
4. Recomendado: en **Settings › Variables and secrets** crea el secreto `TONICA_TOKEN` con una clave que inventes.
5. Espera a que el estado diga **Running** (la primera construcción tarda unos minutos porque descarga los idiomas).
6. En Tónica › Ajustes › Servidor de traducción pega `https://TU-USUARIO-tonica.hf.space`, escribe la misma clave y toca **Probar conexión**.

El Space se duerme tras 48 h sin uso; la primera petición lo despierta (tarda ~1 minuto).

## Opción 2: tu computador

Necesitas Python 3.11.

```bash
cd server
python -m venv .venv && source .venv/bin/activate   # en Windows: .venv\Scripts\activate
pip install torch==2.1.2 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
python setup_models.py "en:es es:en pt:en en:pt"
TONICA_TOKEN=mi-clave uvicorn app:app --host 0.0.0.0 --port 7860
```

El iPhone solo acepta servidores con **https**. Para exponer tu computador de forma segura usa Cloudflare Tunnel:

```bash
cloudflared tunnel --url http://localhost:7860
```

Copia la dirección `https://….trycloudflare.com` que aparece y pégala en Tónica.

## Modo demostración

`TONICA_FAKE=1` marca las líneas en vez de traducirlas. Sirve para probar la conexión sin descargar los idiomas.

## Variables

| Variable | Uso | Por defecto |
|---|---|---|
| `TONICA_TOKEN` | Clave de acceso que pide la app | (sin clave) |
| `TONICA_ORIGINS` | Orígenes permitidos (CORS) | `*` |
| `TONICA_FAKE` | Modo demostración | `0` |
