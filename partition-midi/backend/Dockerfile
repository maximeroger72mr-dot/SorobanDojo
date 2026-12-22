# Python 3.11 : scikit-learn 1.2.0, exigé par oemer, n'est pas publié pour les versions suivantes.
FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 MPLCONFIGDIR=/tmp/matplotlib DATA_DIR=/data
WORKDIR /srv

# Les étapes les plus longues d'abord : elles restent en cache quand le code change.
COPY requirements.txt requirements-omr.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && pip install --no-cache-dir --no-deps -r requirements-omr.txt
COPY scripts ./scripts
RUN python scripts/download_models.py

COPY app ./app
RUN useradd --create-home app && mkdir /data && chown app /data
USER app
VOLUME /data

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
    CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://localhost:8000/api/health', timeout=4)"]
# Un seul processus : la file d'attente est en mémoire.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
