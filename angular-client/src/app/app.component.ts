import { Component } from '@angular/core';
import { RouterOutlet, RouterLink } from '@angular/router';

/**
 * Root component — same shell as vue-client/src/App.vue:
 * dark header, routed content, footer.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  template: `
    <div id="app">
      <header class="bg-dark text-white p-3">
        <div class="container">
          <h1 class="h3 mb-0">
            <a routerLink="/" class="text-white text-decoration-none">Texas Holder Poker Game</a>
          </h1>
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
  `]
})
export class AppComponent {}
