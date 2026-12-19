import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

/** Login page — port of vue-client/src/pages/LoginPage.vue */
@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="login-page">
      <div class="row justify-content-center">
        <div class="col-md-6 col-lg-4">
          <div class="card shadow">
            <div class="card-body p-4">
              <h2 class="card-title text-center mb-4">Login</h2>

              <form (ngSubmit)="handleLogin()">
                <div class="mb-3">
                  <label for="account" class="form-label">Account</label>
                  <input
                    type="text"
                    class="form-control"
                    id="account"
                    name="account"
                    [(ngModel)]="form.account"
                    required
                  >
                </div>

                <div class="mb-3">
                  <label for="password" class="form-label">Password</label>
                  <input
                    type="password"
                    class="form-control"
                    id="password"
                    name="password"
                    [(ngModel)]="form.password"
                    required
                  >
                </div>

                <div class="mb-3 form-check">
                  <input type="checkbox" class="form-check-input" id="remember" name="remember" [(ngModel)]="form.remember">
                  <label class="form-check-label" for="remember">Remember me</label>
                </div>

                <button type="submit" class="btn btn-primary w-100" [disabled]="loading()">
                  @if (loading()) {
                    <span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                  } @else {
                    <span>Login</span>
                  }
                </button>

                @if (error()) {
                  <div class="alert alert-danger mt-3">{{ error() }}</div>
                }
              </form>

              <div class="text-center mt-3">
                <p class="mb-0">Don't have an account? <a routerLink="/register">Register</a></p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      min-height: 70vh;
      display: flex;
      align-items: center;
    }
    .card {
      border: none;
    }
  `]
})
export class LoginComponent {
  private readonly api = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  form = { account: '', password: '', remember: false };
  readonly loading = signal(false);
  readonly error = signal('');

  handleLogin(): void {
    this.loading.set(true);
    this.error.set('');

    this.api.login(this.form.account, this.form.password).subscribe({
      next: (response) => {
        console.log('Login response:', response);

        // New API response format: { success, data: { token, user } }
        if (response?.success && response.data) {
          this.authService.setSession(response.data.token, response.data.user);
        } else if ((response as any)?.token) {
          // Legacy response format: { token, user }
          const legacy = response as any;
          this.authService.setSession(legacy.token, legacy.user);
        } else {
          this.error.set('Invalid response format: ' + JSON.stringify(response));
          this.loading.set(false);
          return;
        }

        this.loading.set(false);
        this.router.navigate(['/rooms']);
      },
      error: (err) => {
        console.error('Login error:', err);
        this.error.set(this.extractError(err, 'Login failed'));
        this.loading.set(false);
      }
    });
  }

  private extractError(err: any, prefix: string): string {
    if (err?.error?.message) return err.error.message;
    if (err?.error) return `${prefix}: ${JSON.stringify(err.error)}`;
    if (err?.message) return err.message;
    return `${prefix}: ${err}`;
  }
}
