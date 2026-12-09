FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TORCH_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 PORT=7860
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir torch==2.5.1 torchvision==0.20.1 --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r requirements.txt
COPY training/ ./training/
COPY api/ ./api/
COPY models/best_unet_metalnut_colorscratch.pth ./models/best_unet_metalnut_colorscratch.pth
COPY demo/examples/ ./demo/examples/
COPY --from=frontend /build/build/ ./frontend/build/
RUN useradd --create-home --uid 1000 app
USER app
EXPOSE 7860
CMD ["sh", "-c", "exec uvicorn api.main:app --host 0.0.0.0 --port ${PORT:-7860} --workers 1"]
