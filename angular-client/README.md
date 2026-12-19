# Texas Holder Poker — Angular Client

An Angular 18 rewrite of the Vue 3 frontend in [`../vue-client`](../vue-client).
It talks to the same Spring Boot backend (`../src`) over REST + STOMP/WebSocket
and implements the same pages and flows.

## Tech Stack

- **Angular 18** (standalone components, signals, new `@if`/`@for` control flow)
- **TypeScript 5.5**, strict mode
- **Bootstrap 5** CSS (same look as the Vue client)
- **RxJS + HttpClient** with a functional auth interceptor
- **@stomp/stompjs + sockjs-client** for WebSocket (same as the Vue client)

## Project Structure

```
src/app/
├── app.component.ts            # Shell: header / router-outlet / footer (was App.vue)
├── app.routes.ts               # Route table + authGuard (was router/index.js)
├── core/
│   ├── models.ts               # ApiResponse, User, Room, GameState, Card, ... interfaces
│   ├── guards/auth.guard.ts    # canActivate guard (was router.beforeEach)
│   ├── interceptors/
│   │   └── auth.interceptor.ts # Adds Bearer token, handles 401 (was axios interceptors)
│   └── services/
│       ├── auth.service.ts     # Signal store (was Pinia authStore + useAuth)
│       ├── api.service.ts      # REST endpoints (was useApi / useTestApi)
│       ├── game.service.ts     # Signal store (was Pinia gameStore)
│       └── websocket.service.ts# STOMP over SockJS (was useWebSocket)
└── pages/
    ├── home/                   # HomePage.vue
    ├── login/                  # LoginPage.vue
    ├── register/               # RegisterPage.vue
    ├── rooms/                  # RoomsPage.vue
    ├── game/                   # GamePage.vue (poker table, seats, actions, WS + polling)
    ├── messages/               # MessagesPage.vue
    └── api-test/               # ApiTestPage.vue
```

## Getting Started

### Prerequisites

- Node.js 18.19+ / 20.11+ / 22+
- npm 10+

### Install & Run

```bash
cd angular-client
npm install
npm start          # ng serve → http://localhost:4200
```

The dev server expects the backend at `http://localhost:8080`
(configurable in `src/environments/environment.development.ts`).

### Build

```bash
npm run build:prod # output: dist/texasholder-angular-client/browser
```

### Docker

```bash
npm run build:prod
docker build -f Dockerfile.simple -t texasholder-angular-frontend .
docker run -p 8081:80 texasholder-angular-frontend
```

## Vue → Angular Mapping

| Vue client | Angular client |
|---|---|
| Pinia `authStore` / `useAuth` | `AuthService` (signals + localStorage) |
| Pinia `gameStore` | `GameService` (signals) |
| `useApi` (axios) | `ApiService` (HttpClient) + `authInterceptor` |
| `useWebSocket` (STOMP/SockJS) | `WebSocketService` (same libraries) |
| `router.beforeEach` guard | `authGuard` (CanActivateFn) |
| `v-model` | `[(ngModel)]` (FormsModule) |
| `v-if` / `v-for` | `@if` / `@for` |
| Bootstrap JS modal (rooms page) | Angular-rendered modal (no Bootstrap JS needed) |
| `import.meta.env.VITE_API_BASE_URL` | `src/environments/environment*.ts` |

## Deliberate Fixes vs. the Vue Client

1. **User info endpoint**: the backend's `GET /api/v1/user/info` takes `uid` as a
   request *param*, but the Vue client called `/api/v1/user/info/{uid}` (path).
   `ApiService.getUserProfile()` now sends `?uid=...` correctly.
2. **STOMP auth header**: the Vue client built an `Authorization` header but never
   passed it to the STOMP client; `WebSocketService` sends it via `connectHeaders`.
3. **Modals**: rendered with Angular conditionals instead of the Bootstrap JS
   modal, removing the Bootstrap JavaScript dependency.
4. **Game page seats**: the 8 repeated seat blocks are generated from a `seats`
   array with `@for` instead of copy-pasted markup.

## Known Backend Gaps (same as the Vue client)

- `POST /api/v1/user/register` does not exist on the backend yet — login
  auto-registers unknown users (`UserApiController`). The register page is ported
  faithfully and will show the backend's error until that endpoint exists.
- `GET/POST /api/v1/user/messages` do not exist on the backend yet.
