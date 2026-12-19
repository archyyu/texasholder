import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

/** Register page — port of vue-client/src/pages/RegisterPage.vue */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="register-page">
      <div class="row justify-content-center">
        <div class="col-md-6 col-lg-4">
          <div class="card shadow">
            <div class="card-body p-4">
              <h2 class="card-title text-center mb-4">Register</h2>

              <form (ngSubmit)="handleRegister()">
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

                <div class="mb-3">
                  <label for="email" class="form-label">Email</label>
                  <input
                    type="email"
                    class="form-control"
                    id="email"
                    name="email"
                    [(ngModel)]="form.email"
                  >
                </div>

                <div class="mb-3">
                  <label for="name" class="form-label">Full Name</label>
                  <input
                    type="text"
                    class="form-control"
                    id="name"
                    name="name"
                    [(ngModel)]="form.name"
                  >
                </div>

                <button type="submit" class="btn btn-primary w-100" [disabled]="loading()">
                  @if (loading()) {
                    <span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                  } @else {
                    <span>Register</span>
                  }
                </button>

                @if (error()) {
                  <div class="alert alert-danger mt-3">{{ error() }}</div>
                }
              </form>

              <div class="text-center mt-3">
                <p class="mb-0">Already have an account? <a routerLink="/login">Login</a></p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .register-page {
      min-height: 70vh;
      display: flex;
      align-items: center;
    }
    .card {
      border: none;
    }
  `]
})
export class RegisterComponent {
  private readonly api = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  form = { account: '', password: '', email: '', name: '' };
  readonly loading = signal(false);
  readonly error = signal('');

  handleRegister(): void {
    this.loading.set(true);
    this.error.set('');

    this.api.register({
      name: this.form.account,
      password: this.form.password,
      email: this.form.email,
      // Additional registration fields (same as the Vue client)
      gendar: 'male',
      birthday: '1990-01-01'
    }).subscribe({
      next: (response) => {
        console.log('Registration response:', response);

        if (response?.success && response.data) {
          this.authService.setSession(response.data.token, response.data.user);
        } else if ((response as any)?.token) {
          const legacy = response as any;
          this.authService.setSession(legacy.token, legacy.user);
        } else {
          this.error.set('Registration failed: ' + JSON.stringify(response));
          this.loading.set(false);
          return;
        }

        this.loading.set(false);
        this.router.navigate(['/rooms']);
      },
      error: (err) => {
        console.error('Registration error:', err);
        this.error.set(this.extractError(err, 'Registration failed'));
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
