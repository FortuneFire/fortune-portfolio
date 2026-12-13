import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { PortfolioService, Project } from '../../services/portfolio.service';
import { ProjectDetailPageComponent } from './project-detail-page.component';

@Component({ standalone: true, template: 'Portfolio' })
class PortfolioStubComponent {}

describe('ProjectDetailPageComponent', () => {
  const first: Project = {
    id: '1', slug: 'first', title: 'First project', highlight: '', description: '',
    categories: [], skills: []
  };
  const second: Project = { ...first, id: '2', slug: 'second', title: 'Second project' };
  let lookup: jasmine.Spy;

  beforeEach(() => {
    lookup = jasmine.createSpy('getProjectBySlug');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'projects/:slug', component: ProjectDetailPageComponent },
          { path: 'portfolio', component: PortfolioStubComponent }
        ]),
        { provide: PortfolioService, useValue: { getProjectBySlug: lookup } }
      ]
    });
  });

  it('shows loading, then passes the loaded project to the detail component', async () => {
    let resolve!: (project: Project | null) => void;
    lookup.and.returnValue(new Promise<Project | null>(r => resolve = r));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first', ProjectDetailPageComponent);
    expect(lookup).toHaveBeenCalledOnceWith('first');
    expect(harness.routeNativeElement?.textContent).toContain('Loading project...');
    expect(harness.routeNativeElement?.querySelector('app-project-detail')).toBeNull();

    resolve(first);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-project-detail h1')?.textContent)
      .toContain('First project');
  });

  it('clears stale content on parameter changes and ignores out-of-order results', async () => {
    let resolveOld!: (project: Project | null) => void;
    let resolveNew!: (project: Project | null) => void;
    lookup.and.callFake((slug: string) => {
      if (slug === 'first') return Promise.resolve(first);
      if (slug === 'old') return new Promise<Project | null>(r => resolveOld = r);
      return new Promise<Project | null>(r => resolveNew = r);
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('First project');

    await harness.navigateByUrl('/projects/old');
    expect(harness.routeNativeElement?.textContent).toContain('Loading project...');
    expect(harness.routeNativeElement?.textContent).not.toContain('First project');
    await harness.navigateByUrl('/projects/second');
    expect(lookup.calls.allArgs()).toEqual([['first'], ['old'], ['second']]);
    resolveNew(second);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Second project');
    resolveOld(first);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Second project');
    expect(harness.routeNativeElement?.textContent).not.toContain('First project');
  });

  it('renders a distinct not-found state with a category-preserving return link', async () => {
    lookup.and.resolveTo(null);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/missing?category=Web');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Project not found');
    expect(harness.routeNativeElement?.querySelector('app-project-detail')).toBeNull();
    const link = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a');
    expect(link?.getAttribute('href')).toBe('/portfolio?category=Web');
    link?.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/portfolio?category=Web');
  });

  it('shows a separate error state for failed lookups', async () => {
    const error = new Error('Firestore unavailable');
    spyOn(console, 'error');
    lookup.and.rejectWith(error);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Unable to load project');
    expect(harness.routeNativeElement?.textContent).not.toContain('Project not found');
    expect(console.error).toHaveBeenCalledWith('Failed to load project:', error);
    expect(harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a')?.getAttribute('href'))
      .toBe('/portfolio');
  });

  it('returns to the selected category from either detail back control', async () => {
    lookup.and.resolveTo(first);
    const harness = await RouterTestingHarness.create();
    for (const selector of ['.back-link', '.floating-back-btn']) {
      await harness.navigateByUrl('/projects/first?category=Web');
      await harness.fixture.whenStable();
      harness.detectChanges();
      harness.routeNativeElement?.querySelector<HTMLButtonElement>(selector)?.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/portfolio?category=Web');
    }
  });
});
