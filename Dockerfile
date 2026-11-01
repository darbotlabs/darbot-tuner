FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY README.md LICENSE MANIFEST.in setup.cfg setup.py requirements.txt ./
COPY darbot_tuner ./darbot_tuner

RUN python -m pip install --no-cache-dir .

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/health', timeout=2)"

CMD ["python", "-m", "darbot_tuner", "--web", "--host", "0.0.0.0", "--port", "5000"]
