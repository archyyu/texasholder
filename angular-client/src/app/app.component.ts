import { Component } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';

/**
 * Root component — same shell as vue-client/src/App.vue:
 * dark header, routed content, footer.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div id="app">
      <header class="bg-dark text-white p-3">
        <div class="container d-flex flex-wrap align-items-center gap-3">
          <h1 class="h3 mb-0 me-auto">
            <a routerLink="/" class="text-white text-decoration-none">Texas Holder Poker Game</a>
          </h1>
          <nav class="d-flex flex-wrap align-items-center gap-1" aria-label="Main navigation">
            <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" class="app-nav-link">Home</a>
            <a routerLink="/rooms" routerLinkActive="active" class="app-nav-link">Rooms</a>
            <a routerLink="/messages" routerLinkActive="active" class="app-nav-link">Messages</a>
            <a routerLink="/api-test" routerLinkActive="active" class="app-nav-link">API Test</a>
            <a routerLink="/login" routerLinkActive="active" class="app-nav-link">Login</a>
          </nav>
        </div>
      </header>

      <main class="container mt-4">
        <router-outlet />
      </main>

      <footer class="bg-light text-center p-3 mt-5">
        <p class="mb-0">© 2023 Texas Holder Poker. All rights reserved.</p>
      </footer>
    </div>
  `,
  styles: [`
    #app {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    main {
      flex: 1;
    }
    .app-nav-link {
      color: rgba(255, 255, 255, 0.75);
      text-decoration: none;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 0.95rem;
      transition: background-color 0.15s, color 0.15s;
    }
    .app-nav-link:hover {
      color: #fff;
      background: rgba(255, 255, 255, 0.1);
    }
    .app-nav-link.active {
      color: #fff;
      background: rgba(255, 255, 255, 0.18);
      font-weight: 600;
    }
  `]
})
export class AppComponent {}
