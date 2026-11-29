# Tónica — servidor para Hugging Face Spaces (SDK: Docker) o cualquier servidor con Docker.
FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 user

ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    TORCH_HOME=/home/user/models \
    TONICA_DATA=/tmp/tonica \
    PYTHONUNBUFFERED=1

WORKDIR /home/user/app
COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir torch==2.1.2 torchaudio==2.1.2 --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r requirements.txt

USER user
COPY --chown=user . .

# Idiomas de traducción (origen:destino). Las demás combinaciones pasan por el inglés.
ARG LANG_PAIRS="en:es es:en pt:en en:pt fr:en it:en de:en en:fr"
RUN python setup_models.py "$LANG_PAIRS"

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
