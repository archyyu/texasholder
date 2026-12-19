import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';

/**
 * Route guard replacing the vue-router beforeEach hook:
 * routes with `canActivate: [authGuard]` require a token in localStorage.
 */
export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  const isAuthenticated = localStorage.getItem('token') !== null;

  if (!isAuthenticated) {
    return router.createUrlTree(['/login']);
  }
  return true;
};
