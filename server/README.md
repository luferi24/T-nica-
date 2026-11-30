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

Separa canciones en pistas (voz, batería, bajo, guitarra, teclado y otros) con **Demucs** y traduce letras con **Argos Translate**. Ambos son libres (licencia MIT) y funcionan sin APIs de pago.

La app Tónica se conecta a este servidor desde **Ajustes › Servidor**.

## Opción 1: Hugging Face Spaces (gratis, recomendado)

1. Crea una cuenta en https://huggingface.co.
2. **Spaces › Create new Space** → nombre `tonica`, SDK **Docker**, hardware **CPU basic (gratis)**.
3. Sube estos archivos (`app.py`, `setup_models.py`, `requirements.txt`, `Dockerfile`, `README.md`) con **Files › Add file › Upload files**.
4. Recomendado: en **Settings › Variables and secrets** crea el secreto `TONICA_TOKEN` con una clave que inventes.
5. Espera a que el estado diga **Running** (la primera construcción tarda 10–20 minutos porque descarga los modelos).
6. En Tónica › Ajustes › Servidor pega `https://TU-USUARIO-tonica.hf.space`, escribe la misma clave y toca **Probar conexión**.

Notas:
- En CPU gratuita una canción de 4 minutos tarda varios minutos en separarse (las pistas se procesan una a la vez).
- El Space se duerme tras 48 h sin uso; la primera petición lo despierta (tarda ~1 minuto).
- Los archivos se borran automáticamente a las 3 horas. Tónica descarga las pistas a tu teléfono en cuanto terminan.

## Opción 2: tu computador

Necesitas Python 3.11 y ffmpeg.

```bash
cd server
python -m venv .venv && source .venv/bin/activate   # en Windows: .venv\Scripts\activate
pip install torch==2.1.2 torchaudio==2.1.2 --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
python setup_models.py "en:es es:en pt:en en:pt"
TONICA_TOKEN=mi-clave uvicorn app:app --host 0.0.0.0 --port 7860
```

El iPhone solo acepta servidores con **https**. Para exponer tu computador de forma segura usa Cloudflare Tunnel:

```bash
cloudflared tunnel --url http://localhost:7860
```

Copia la dirección `https://….trycloudflare.com` que aparece y pégala en Tónica.

Con una GPU NVIDIA la separación tarda segundos: instala la versión CUDA de PyTorch en lugar de la de CPU.

## Modo demostración

`TONICA_FAKE=1` separa con filtros simples (no es IA). Sirve para probar la conexión sin descargar los modelos.

## Variables

| Variable | Uso | Por defecto |
|---|---|---|
| `TONICA_TOKEN` | Clave de acceso que pide la app | (sin clave) |
| `TONICA_ORIGINS` | Orígenes permitidos (CORS) | `*` |
| `TONICA_MAX_MB` | Tamaño máximo del archivo | `60` |
| `TONICA_MAX_MINUTES` | Duración máxima | `12` |
| `TONICA_FAKE` | Modo demostración sin IA | `0` |
| `AUDD_TOKEN` | Clave de AudD para «Reconocer canción» (así no hace falta ponerla en cada teléfono) | (sin clave) |
