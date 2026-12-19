# ---- Build stage: Node + Angular CLI ----
FROM node:20-alpine AS build
WORKDIR /app

# No package-lock.json is committed yet, so use `npm install`
# (switch to `npm ci` once a lockfile exists)
COPY package.json ./
RUN npm install

COPY . .

# Bake the backend API base URL into the Angular environment at build time.
# Override with: docker build --build-arg API_BASE_URL=http://<node-ip>:30081 ...
# In GitHub Actions this comes from the repository variable API_BASE_URL.
ARG API_BASE_URL=http://localhost:30081
RUN printf 'export const environment = {\n  production: true,\n  apiBaseUrl: "%s",\n  wsEndpoint: "/ws"\n};\n' "$API_BASE_URL" \
    > src/environments/environment.prod.ts

RUN npm run build:prod

# ---- Runtime stage: nginx serving the static bundle ----
FROM nginx:1.25-alpine

# Angular application builder outputs to dist/<project>/browser
COPY --from=build /app/dist/texasholder-angular-client/browser /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s \
  CMD curl -f http://localhost/ || exit 1
