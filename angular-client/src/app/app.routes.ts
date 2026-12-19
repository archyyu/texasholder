import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';

/**
 * Route table — mirrors vue-client/src/router/index.js.
 * Routes marked with authGuard require a token in localStorage.
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home.component').then((m) => m.HomeComponent)
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent)
  },
  {
    path: 'register',
    loadComponent: () => import('./pages/register/register.component').then((m) => m.RegisterComponent)
  },
  {
    path: 'rooms',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/rooms/rooms.component').then((m) => m.RoomsComponent)
  },
  {
    path: 'game/:roomId',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/game/game.component').then((m) => m.GameComponent)
  },
  {
    path: 'messages',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/messages/messages.component').then((m) => m.MessagesComponent)
  },
  {
    path: 'api-test',
    loadComponent: () => import('./pages/api-test/api-test.component').then((m) => m.ApiTestComponent)
  },
  { path: '**', redirectTo: '' }
];
