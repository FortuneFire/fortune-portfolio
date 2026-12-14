import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom, of } from 'rxjs';

import { PortfolioComponent } from './portfolio.component';
import { PortfolioService, Project } from '../../services/portfolio.service';

@Component({ standalone: true, template: 'Project route' })
class ProjectRouteStubComponent {}

describe('PortfolioComponent navigation', () => {
  const projects: Project[] = [
    { title: 'First', slug: 'first', highlight: '', description: '', categories: ['Web & Apps'], skills: [] },
    { title: 'Second', slug: 'second', highlight: '', description: '', categories: ['Design'], skills: [] },
    { title: 'No slug', highlight: '', description: '', categories: ['Design'], skills: [] }
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'portfolio', component: PortfolioComponent },
          { path: 'projects/:slug', component: ProjectRouteStubComponent }
        ]),
        provideLocationMocks(),
        { provide: PortfolioService, useValue: { getPublishedProjects: () => of(projects) } }
      ]
    });
  });

  it('restores a category from the URL and navigates to the selected slug', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/portfolio?category=Web%20%26%20Apps', PortfolioComponent);
    const card = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('.project-card');

    expect(document.title).toBe('Projects | Fortune Mlilo Portfolio');
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href)
      .toBe('https://fortune-portfolio-b56b3.web.app/portfolio');
    expect(component.selectedFilter).toBe('Web & Apps');
    expect(harness.routeNativeElement?.querySelectorAll('.project-card').length).toBe(1);
    expect(card?.getAttribute('href')).toBe('/projects/first?category=Web%20%26%20Apps');

    card?.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/projects/first?category=Web%20%26%20Apps');
  });

  it('preserves the selected category through browser back and forward', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    const component = await harness.navigateByUrl('/portfolio', PortfolioComponent);
    expect(component.selectedFilter).toBe('All');

    component.onCategoryClick('Design');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/portfolio?category=Design');
    const cards = harness.routeNativeElement?.querySelectorAll<HTMLAnchorElement>('.project-card');
    expect(cards?.length).toBe(2);
    expect(cards?.[1].getAttribute('href')).toBeNull();
    expect(cards?.[1].getAttribute('aria-disabled')).toBe('true');
    expect(cards?.[1].textContent).toContain('Project link unavailable');
    cards?.[0].click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/projects/second?category=Design');

    const location = TestBed.inject(Location);
    let navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
    location.back();
    await navigation;
    harness.detectChanges();
    expect(router.url).toBe('/portfolio?category=Design');
    expect(harness.routeNativeElement?.querySelectorAll('.project-card').length).toBe(2);

    navigation = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
    location.forward();
    await navigation;
    expect(router.url).toBe('/projects/second?category=Design');
  });

  it('responds to category query changes and clears the category for All', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/portfolio?category=Design', PortfolioComponent);
    await harness.navigateByUrl('/portfolio?category=Web%20%26%20Apps');
    expect(component.selectedFilter).toBe('Web & Apps');
    expect(harness.routeNativeElement?.querySelectorAll('.project-card').length).toBe(1);

    component.onCategoryClick('All');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/portfolio');
    expect(harness.routeNativeElement?.querySelectorAll('.project-card').length).toBe(3);
  });

  it('uses pressed buttons for desktop filtering and updates the route', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/portfolio', PortfolioComponent);
    const buttons = harness.routeNativeElement?.querySelectorAll<HTMLButtonElement>('#filters button');
    const design = Array.from(buttons ?? []).find(button => button.textContent?.trim() === 'Design');

    expect(design?.type).toBe('button');
    expect(design?.getAttribute('aria-pressed')).toBe('false');
    design?.focus();
    expect(document.activeElement === design).toBeTrue();
    design?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(design?.getAttribute('aria-pressed')).toBe('true');
    expect(harness.routeNativeElement?.querySelectorAll('.project-card').length).toBe(2);
    expect(TestBed.inject(Router).url).toBe('/portfolio?category=Design');
  });

  it('uses a native select that follows category navigation and filters projects', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/portfolio?category=Design', PortfolioComponent);
    const select = harness.routeNativeElement?.querySelector<HTMLSelectElement>('select[aria-label]');
    expect(select?.value).toBe('Design');

    if (!select) fail('Category select is missing');
    else {
      select.value = 'Web & Apps';
      select.dispatchEvent(new Event('change'));
    }
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/portfolio?category=Web%20%26%20Apps');
    expect(harness.routeNativeElement?.querySelectorAll('.project-card').length).toBe(1);

    await harness.navigateByUrl('/portfolio?category=Design');
    harness.detectChanges();
    expect(select?.value).toBe('Design');
  });
});
