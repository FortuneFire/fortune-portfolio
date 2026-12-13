import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { map, take } from 'rxjs';
import { ADMIN_UID } from './admin-identity';
import { AuthenticationService } from './authentication.service';

/**
 * Administrator guard for dashboard routes.
 *
 * Access rules:
 * - Authenticated admin (UID matches ADMIN_UID) → allowed
 * - Authenticated non-admin → redirect to '/'
 * - Unauthenticated → redirect to '/sign-in'
 */
export const adminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthenticationService);
  const router = inject(Router);

  return authService.getAuthState().pipe(
    take(1),
    map(user => {
      // User is authenticated
      if (user) {
        // Check if user is the administrator
        if (user.uid === ADMIN_UID) {
          return true;  // Admin access granted
        }
        // User is authenticated but not admin
        return router.parseUrl('/');  // Redirect non-admin users to home
      }
      // User is not authenticated
      return router.parseUrl('/sign-in');  // Redirect to sign-in
    })
  );
};

