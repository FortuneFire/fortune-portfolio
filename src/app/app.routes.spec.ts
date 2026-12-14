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
    const lookup = jasmine.createSpy('getPublishedProjectBySlug').and.resolveTo(project);
    const auth = jasmine.createSpyObj('AuthenticationService', ['getAuthState']);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        { provide: PortfolioService, useValue: { getPublishedProjectBySlug: lookup, getPublishedProjects: () => of([project]) } },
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

describe('Dashboard navigation', () => {
  const auth = jasmine.createSpyObj('AuthenticationService', ['getAuthState']);
  const removedRoutes = [
    'project-slug-migration',
    'project-publication-preview',
    'project-publication-migration'
  ];

  beforeEach(() => {
    auth.getAuthState.calls.reset();
    auth.getAuthState.and.returnValue(of({ uid: ADMIN_UID }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(appRoutes),
        provideNoopAnimations(),
        { provide: AuthenticationService, useValue: auth },
        { provide: Auth, useValue: {} },
        { provide: PortfolioService, useValue: { getAdminProjects: () => of([]) } }
      ]
    });
  });

  it('keeps permanent dashboard routes and removes the completed migration routes', () => {
    const dashboard = appRoutes.find(route => route.path === 'dashboard');
    const paths = dashboard?.children?.map(route => route.path);
    expect(paths).toContain('');
    expect(paths).toContain('manage');
    expect(paths).toContain('add');
    for (const route of removedRoutes) expect(paths).not.toContain(route);
    expect(dashboard?.canActivateChild?.length).toBeGreaterThan(0);
  });

  it('keeps permanent navigation and opens Manage Projects from the sidebar', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard');
    const root = harness.routeNativeElement;
    const sidebar = root?.querySelector('#dashboard-sidebar');
    const menuButton = root?.querySelector<HTMLButtonElement>('.menu-toggle');
    const link = root?.querySelector<HTMLAnchorElement>('a[href="/dashboard/manage"]');
    const nav = root?.querySelector('nav[aria-label="Dashboard navigation"]');

    for (const label of ['Overview', 'Manage Projects', 'Add Project', 'Users', 'Settings']) {
      expect(nav?.textContent).toContain(label);
    }
    expect(nav?.textContent).not.toContain('Migration');
    menuButton?.click();
    harness.detectChanges();
    expect(sidebar?.classList.contains('sidebar-open')).toBeTrue();

    link?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/dashboard/manage');
    expect(link?.classList.contains('active')).toBeTrue();
    expect(sidebar?.classList.contains('sidebar-open')).toBeFalse();
  });

  for (const test of [
    { user: null, destination: '/sign-in' },
    { user: { uid: 'not-admin' }, destination: '/' }
  ]) {
    it(`redirects non-admin access to ${test.destination}`, async () => {
      auth.getAuthState.and.returnValue(of(test.user));
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/dashboard/manage');
      expect(TestBed.inject(Router).url).toBe(test.destination);
      expect(harness.routeNativeElement?.querySelector('app-manage-projects')).toBeNull();
    });
  }
});
