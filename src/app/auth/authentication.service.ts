import { Injectable, inject } from '@angular/core';
import { Auth, authState, User } from '@angular/fire/auth';
import { Observable } from 'rxjs';

/**
 * Authentication service wraps AngularFire's authState for dependency injection.
 * This enables reliable testing of authentication-dependent components.
 */
@Injectable({ providedIn: 'root' })
export class AuthenticationService {
  private auth = inject(Auth);

  getAuthState(): Observable<User | null> {
    return authState(this.auth);
  }
}
