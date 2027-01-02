import { Injectable, signal, computed } from '@angular/core';
import { User } from '../models';

/**
 * Authentication state store — replaces the Pinia `authStore` from the Vue client.
 * Uses Angular signals; persists token + user in localStorage so sessions
 * survive page refreshes.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly TOKEN_KEY = 'token';
  private readonly USER_KEY = 'user';

  readonly token = signal<string | null>(null);
  readonly user = signal<User | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly isAuthenticated = computed(() => !!this.token());
  readonly currentUser = computed(() => this.user());
  readonly userId = computed(() => this.user()?.uid ?? this.user()?.id ?? null);
  readonly username = computed(() => this.user()?.name ?? this.user()?.username ?? 'Guest');

  constructor() {
    this.initializeFromLocalStorage();
  }

  /** Restore session from localStorage (handles page refresh). */
  initializeFromLocalStorage(): void {
    try {
      const token = localStorage.getItem(this.TOKEN_KEY);
      const userJson = localStorage.getItem(this.USER_KEY);
      if (token && userJson) {
        this.token.set(token);
        this.user.set(JSON.parse(userJson));
      }
    } catch (err) {
      console.error('Failed to initialize auth from localStorage:', err);
    }
  }

  /** Persist a fresh session (token + user) to localStorage and signals. */
  setSession(token: string, user: User): void {
    localStorage.setItem(this.TOKEN_KEY, token);
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    this.token.set(token);
    this.user.set(user);
    this.error.set(null);
  }

  setUser(user: User | null): void {
    this.user.set(user);
    if (user) {
      localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    }
  }

  updateUserProfile(profileData: Partial<User>): void {
    const current = this.user();
    if (current) {
      this.setUser({ ...current, ...profileData });
    }
  }

  getToken(): string | null {
    return this.token();
  }

  clearAuth(): void {
    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.USER_KEY);
    this.token.set(null);
    this.user.set(null);
    this.error.set(null);
  }
}
