import { TestBed } from '@angular/core/testing';
import { Auth } from '@angular/fire/auth';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { appRoutes } from './app.routes';
import { ADMIN_UID } from './auth/admin-identity';
import { AuthenticationService } from './auth/authentication.service';
import { PortfolioService } from './services/portfolio.service';

describe('Project slug migration dashboard route', () => {
  const auth = jasmine.createSpyObj('AuthenticationService', ['getAuthState']);

  beforeEach(() => {
    auth.getAuthState.calls.reset();
    auth.getAuthState.and.returnValue(of({ uid: ADMIN_UID }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        provideNoopAnimations(),
        { provide: AuthenticationService, useValue: auth },
        { provide: Auth, useValue: {} },
        { provide: PortfolioService, useValue: {} }
      ]
    });
  });

  it('renders the migration page on direct navigation for an admin', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard/project-slug-migration');

    expect(TestBed.inject(Router).url).toBe('/dashboard/project-slug-migration');
    expect(harness.routeNativeElement?.querySelector('app-project-slug-migration h1')?.textContent)
      .toContain('Project Slug Migration');
    expect(auth.getAuthState).toHaveBeenCalled();
  });

  it('navigates from the sidebar, marks the link active, and closes the drawer', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard');
    const root = harness.routeNativeElement;
    const sidebar = root?.querySelector('#dashboard-sidebar');
    const menuButton = root?.querySelector<HTMLButtonElement>('.menu-toggle');
    const link = root?.querySelector<HTMLAnchorElement>(
      'a[href="/dashboard/project-slug-migration"]'
    );

    expect(link?.textContent).toContain('Project Slug Migration');
    menuButton?.click();
    harness.detectChanges();
    expect(sidebar?.classList.contains('sidebar-open')).toBeTrue();

    link?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/dashboard/project-slug-migration');
    expect(root?.querySelector('app-project-slug-migration h1')?.textContent)
      .toContain('Project Slug Migration');
    expect(link?.classList.contains('active')).toBeTrue();
    expect(sidebar?.classList.contains('sidebar-open')).toBeFalse();
  });

  it('redirects unauthenticated direct access to sign-in', async () => {
    auth.getAuthState.and.returnValue(of(null));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard/project-slug-migration');

    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(harness.routeNativeElement?.querySelector('app-project-slug-migration')).toBeNull();
  });

  it('redirects a signed-in non-admin away from the migration page', async () => {
    auth.getAuthState.and.returnValue(of({ uid: 'not-admin' }));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard/project-slug-migration');

    expect(TestBed.inject(Router).url).toBe('/');
    expect(harness.routeNativeElement?.querySelector('app-project-slug-migration')).toBeNull();
  });
});
