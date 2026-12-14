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
    id: '1', slug: 'first', title: 'First project', highlight: 'First public project summary.',
    description: '', keyIMG: 'https://images.example.test/first.png', categories: [], skills: []
  };
  const second: Project = { ...first, id: '2', slug: 'second', title: 'Second project' };
  let lookup: jasmine.Spy;

  async function updateAnnouncement(harness: RouterTestingHarness): Promise<void> {
    harness.detectChanges();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    harness.detectChanges();
  }

  beforeEach(() => {
    lookup = jasmine.createSpy('getPublishedProjectBySlug');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'projects/:slug', component: ProjectDetailPageComponent },
          { path: 'portfolio', component: PortfolioStubComponent }
        ]),
        { provide: PortfolioService, useValue: { getPublishedProjectBySlug: lookup } }
      ]
    });
  });

  it('shows loading, then passes the loaded project to the detail component', async () => {
    let resolve!: (project: Project | null) => void;
    lookup.and.returnValue(new Promise<Project | null>(r => resolve = r));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first', ProjectDetailPageComponent);
    expect(lookup).toHaveBeenCalledOnceWith('first');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const status = harness.routeNativeElement?.querySelector('[role="status"]');
    expect(status?.textContent).toContain('Loading project.');
    expect(status?.getAttribute('aria-live')).toBe('polite');
    expect(status?.getAttribute('aria-atomic')).toBe('true');
    expect(harness.routeNativeElement?.querySelector('.loading-placeholder')?.getAttribute('aria-hidden'))
      .toBe('true');
    expect(harness.routeNativeElement?.querySelector('app-project-detail')).toBeNull();

    resolve(first);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-project-detail h1')?.textContent)
      .toContain('First project');
    expect(harness.routeNativeElement?.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toContain('Project loaded: First project.');
    expect(harness.routeNativeElement?.querySelector('main') === document.activeElement).toBeFalse();
    expect(document.title).toBe('First project | Fortune Portfolio');
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href)
      .toBe('https://fortune-portfolio-b56b3.web.app/projects/first');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
    expect(document.head.querySelector('meta[property="og:image"]')?.getAttribute('content'))
      .toBe('https://images.example.test/first.png');
    const projectSchema = JSON.parse(document.head.querySelector('#page-json-ld')?.textContent || '{}');
    expect(projectSchema['@type']).toBe('CreativeWork');
    expect(projectSchema.description).toBe('First public project summary.');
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
    await harness.fixture.whenStable();
    await updateAnnouncement(harness);
    const status = harness.routeNativeElement?.querySelector('[role="status"]');
    expect(status?.textContent).toContain('Loading project.');
    expect(harness.routeNativeElement?.textContent).not.toContain('First project');
    await harness.navigateByUrl('/projects/second');
    await harness.fixture.whenStable();
    await updateAnnouncement(harness);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toContain('Loading project.');
    expect(harness.routeNativeElement?.querySelector('app-project-detail')).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
    expect(lookup.calls.allArgs()).toEqual([['first'], ['old'], ['second']]);
    resolveOld(first);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(status?.textContent).toContain('Loading project.');
    expect(harness.routeNativeElement?.querySelector('app-project-detail')).toBeNull();
    expect(harness.routeNativeElement?.textContent).not.toContain('First project');

    resolveNew(second);
    await harness.fixture.whenStable();
    await updateAnnouncement(harness);
    expect(harness.routeNativeElement?.textContent).toContain('Second project');
    expect(status?.textContent).toContain('Project loaded: Second project.');
    expect(harness.routeNativeElement?.textContent).not.toContain('First project');
  });

  it('renders a distinct not-found state with a category-preserving return link', async () => {
    lookup.and.resolveTo(null);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/missing?category=Web');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Project not found');
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent)
      .toContain('Project not found.');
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
    await harness.navigateByUrl('/projects/first?category=Web');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent)
      .toContain('Unable to load project');
    expect(harness.routeNativeElement?.textContent).not.toContain('Project not found');
    expect(harness.routeNativeElement?.textContent).not.toContain(error.message);
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')).toBeNull();
    expect(console.error).toHaveBeenCalledWith('Failed to load project:', error);
    const link = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a');
    expect(link?.getAttribute('href')).toBe('/portfolio?category=Web');
    link?.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/portfolio?category=Web');
  });

  it('updates the same live region for loading, success, not-found and error', async () => {
    let resolveFirst!: (project: Project | null) => void;
    spyOn(console, 'error');
    lookup.and.callFake((slug: string) => {
      if (slug === 'first') return new Promise<Project | null>(resolve => resolveFirst = resolve);
      if (slug === 'missing') return Promise.resolve(null);
      return Promise.reject(new Error('Unavailable'));
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first');
    await updateAnnouncement(harness);
    const status = harness.routeNativeElement?.querySelector('[role="status"]');
    expect(status?.textContent).toContain('Loading project.');

    resolveFirst(first);
    await harness.fixture.whenStable();
    await updateAnnouncement(harness);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toContain('Project loaded: First project.');

    await harness.navigateByUrl('/projects/missing');
    await harness.fixture.whenStable();
    await updateAnnouncement(harness);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toContain('Project not found.');

    await harness.navigateByUrl('/projects/failure');
    await harness.fixture.whenStable();
    await updateAnnouncement(harness);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toContain('Unable to load project.');
    expect(harness.routeNativeElement?.querySelectorAll('[role="status"]').length).toBe(1);
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps focus through repeated retries and moves it to the loaded project', async () => {
    let rejectRetry!: (error: Error) => void;
    let resolveRetry!: (project: Project | null) => void;
    spyOn(console, 'error');
    lookup.and.callFake(() => {
      if (lookup.calls.count() === 1) return Promise.reject(new Error('Unavailable'));
      if (lookup.calls.count() === 2) {
        return new Promise<Project | null>((_, reject) => rejectRetry = reject);
      }
      return new Promise<Project | null>(resolve => resolveRetry = resolve);
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first');
    await harness.fixture.whenStable();
    harness.detectChanges();

    const retry = harness.routeNativeElement?.querySelector<HTMLButtonElement>('button');
    expect(retry?.textContent).toContain('Retry');
    retry?.focus();
    expect(retry === document.activeElement).toBeTrue();
    retry?.click();
    retry?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(lookup.calls.allArgs()).toEqual([['first'], ['first']]);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent)
      .toContain('Loading project.');
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('button')).toBe(retry);
    expect(retry?.getAttribute('aria-disabled')).toBe('true');
    expect(retry === document.activeElement).toBeTrue();

    rejectRetry(new Error('Still unavailable'));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent)
      .toContain('Unable to load project');
    expect(harness.routeNativeElement?.querySelector('button')).toBe(retry);
    expect(retry?.getAttribute('aria-disabled')).toBeNull();
    expect(retry === document.activeElement).toBeTrue();

    retry?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(lookup.calls.allArgs()).toEqual([['first'], ['first'], ['first']]);
    expect(retry === document.activeElement).toBeTrue();

    resolveRetry(first);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-project-detail h1')?.textContent)
      .toContain('First project');
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent)
      .toContain('Project loaded: First project.');
    expect(harness.routeNativeElement?.querySelector('main') === document.activeElement).toBeTrue();
    expect(harness.routeNativeElement?.querySelector('[role="alert"]')).toBeNull();
  });

  it('retries the new slug after navigating away from a pending retry', async () => {
    let resolveRetry!: (project: Project | null) => void;
    let resolveNewRetry!: (project: Project | null) => void;
    spyOn(console, 'error');
    lookup.and.callFake((slug: string) => {
      if (slug === 'second' && lookup.calls.count() === 3) return Promise.reject(new Error('Unavailable'));
      if (slug === 'second') return new Promise<Project | null>(resolve => resolveNewRetry = resolve);
      if (lookup.calls.count() === 1) return Promise.reject(new Error('Unavailable'));
      return new Promise<Project | null>(resolve => resolveRetry = resolve);
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first');
    await harness.fixture.whenStable();
    harness.detectChanges();
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button')?.click();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role="status"]')).not.toBeNull();

    await harness.navigateByUrl('/projects/second');
    await harness.fixture.whenStable();
    await updateAnnouncement(harness);
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent)
      .toContain('Unable to load project');
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button')?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(lookup.calls.allArgs()).toEqual([['first'], ['first'], ['second'], ['second']]);
    resolveRetry(first);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role="status"]')?.textContent)
      .toContain('Loading project.');
    expect(harness.routeNativeElement?.querySelector('app-project-detail')).toBeNull();
    resolveNewRetry(second);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Second project');
    expect(harness.routeNativeElement?.textContent).not.toContain('First project');
  });

  it('does not steal focus if the user moves outside the status panel during retry', async () => {
    let resolveRetry!: (project: Project | null) => void;
    spyOn(console, 'error');
    lookup.and.callFake(() => lookup.calls.count() === 1
      ? Promise.reject(new Error('Unavailable'))
      : new Promise<Project | null>(resolve => resolveRetry = resolve));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const retry = harness.routeNativeElement?.querySelector<HTMLButtonElement>('button');
    retry?.focus();
    retry?.click();
    harness.detectChanges();
    const outsideButton = document.createElement('button');
    harness.fixture.nativeElement.appendChild(outsideButton);
    outsideButton.focus();

    resolveRetry(first);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-project-detail h1')?.textContent)
      .toContain('First project');
    expect(outsideButton === document.activeElement).toBeTrue();
    outsideButton.remove();
  });

  it('moves focus to the not-found heading if a focused retry finds no project', async () => {
    spyOn(console, 'error');
    lookup.and.callFake(() => lookup.calls.count() === 1
      ? Promise.reject(new Error('Unavailable'))
      : Promise.resolve(null));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/projects/first');
    await harness.fixture.whenStable();
    harness.detectChanges();
    const retry = harness.routeNativeElement?.querySelector<HTMLButtonElement>('button');
    retry?.focus();
    retry?.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Project not found');
    expect(harness.routeNativeElement?.querySelector('h1') === document.activeElement).toBeTrue();
  });

  it('returns to the selected category from either detail back control', async () => {
    lookup.and.resolveTo(first);
    spyOnProperty(window, 'pageYOffset', 'get').and.returnValue(251);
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
