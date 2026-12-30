FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 SKYDECK_HOST=0.0.0.0
COPY index.html manifest.json config.js server.py ./
COPY assets/ assets/
COPY src/ src/
USER 65534:65534
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --start-interval=2s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/healthz', timeout=3)"
CMD ["python", "server.py"]
