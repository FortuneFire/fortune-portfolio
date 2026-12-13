import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { of, Observable } from 'rxjs';

import { adminGuard } from './admin-guard';
import { ADMIN_UID } from './admin-identity';
import { AuthenticationService } from './authentication.service';

describe('adminGuard', () => {
  let mockRouter: jasmine.SpyObj<Router>;
  let mockAuthService: jasmine.SpyObj<AuthenticationService>;

  beforeEach(() => {
    mockRouter = jasmine.createSpyObj('Router', ['parseUrl']);
    mockAuthService = jasmine.createSpyObj('AuthenticationService', ['getAuthState']);

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: AuthenticationService, useValue: mockAuthService }
      ]
    });
  });

  it('should allow access for authenticated administrator', async () => {
    mockAuthService.getAuthState.and.returnValue(
      of({ uid: ADMIN_UID } as any)
    );

    const result = TestBed.runInInjectionContext(() =>
      adminGuard({ data: {} } as any, { url: '/dashboard' } as any)
    );

    const guardResult = await firstValueFrom(result as Observable<any>);
    expect(guardResult).toBe(true);
  });

  it('should redirect non-admin authenticated users to home', async () => {
    const fakeUrlTree: UrlTree = { toString: () => '/' } as any;
    mockRouter.parseUrl.and.returnValue(fakeUrlTree);

    mockAuthService.getAuthState.and.returnValue(
      of({ uid: 'different-uid-not-admin' } as any)
    );

    const result = TestBed.runInInjectionContext(() =>
      adminGuard({ data: {} } as any, { url: '/dashboard' } as any)
    );

    const guardResult = await firstValueFrom(result as Observable<any>);
    expect(mockRouter.parseUrl).toHaveBeenCalledWith('/');
    expect(guardResult).toEqual(fakeUrlTree);
  });

  it('should redirect unauthenticated users to sign-in', async () => {
    const fakeUrlTree: UrlTree = { toString: () => '/sign-in' } as any;
    mockRouter.parseUrl.and.returnValue(fakeUrlTree);

    mockAuthService.getAuthState.and.returnValue(of(null));

    const result = TestBed.runInInjectionContext(() =>
      adminGuard({ data: {} } as any, { url: '/dashboard' } as any)
    );

    const guardResult = await firstValueFrom(result as Observable<any>);
    expect(mockRouter.parseUrl).toHaveBeenCalledWith('/sign-in');
    expect(guardResult).toEqual(fakeUrlTree);
  });
});






