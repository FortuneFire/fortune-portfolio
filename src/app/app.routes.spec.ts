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
import { ProjectDetailPageComponent } from './components/project-detail-page/project-detail-page.component';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';

describe('Public project detail route', () => {
  it('is a public layout child before the wildcard and loads on direct navigation', async () => {
    const publicRoute = appRoutes.find(route => route.component === PublicLayoutComponent);
    expect(publicRoute?.children?.find(route => route.path === 'projects/:slug')?.component)
      .toBe(ProjectDetailPageComponent);
    expect(appRoutes.indexOf(publicRoute!)).toBeLessThan(appRoutes.findIndex(route => route.path === '**'));

    const project = {
      id: '1', slug: 'example', title: 'Example project', highlight: '', description: '',
      categories: ['Web'], skills: []
    };
    const lookup = jasmine.createSpy('getProjectBySlug').and.resolveTo(project);
    const auth = jasmine.createSpyObj('AuthenticationService', ['getAuthState']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        { provide: PortfolioService, useValue: { getProjectBySlug: lookup, getProjects: () => of([project]) } },
        { provide: Auth, useValue: { onAuthStateChanged: (next: (user: null) => void) => {
          next(null);
          return () => {};
        } } },
        { provide: AuthenticationService, useValue: auth }
      ]
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/example');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/projects/example');
    expect(harness.routeNativeElement?.querySelector('app-project-detail h1')?.textContent)
      .toContain('Example project');
    expect(lookup).toHaveBeenCalledOnceWith('example');
    expect(auth.getAuthState).not.toHaveBeenCalled();

    await harness.navigateByUrl('/portfolio?category=Web');
    harness.routeNativeElement?.querySelector<HTMLAnchorElement>('.project-card')?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/projects/example?category=Web');
    expect(harness.routeNativeElement?.querySelector('app-project-detail h1')?.textContent)
      .toContain('Example project');
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('.back-link')?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/portfolio?category=Web');
    expect(harness.routeNativeElement?.querySelector('.filter.active')?.textContent).toContain('Web');
  });
});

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
