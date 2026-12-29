# The whole app in one image: FastAPI also serves the built page.

FROM node:24-slim AS web
WORKDIR /web
# Only these two first: as long as they stay the same, Docker reuses the
# installed packages from the last build.
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web .
RUN npm run build

# Node is not needed any more, so the final image starts from Python only.
FROM python:3.13-slim
WORKDIR /app/api
COPY solver ../solver
COPY api/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY api .
COPY --from=web /web/dist ../web/dist

# Not as root, in case someone ever breaks in through the app.
RUN useradd app
USER app
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "main:app", "--host", "0.0.0.0"]
