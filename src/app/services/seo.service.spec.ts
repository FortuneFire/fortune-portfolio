import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';

import { SeoService, SITE_URL } from './seo.service';

describe('SeoService', () => {
  let service: SeoService;
  let title: Title;
  let meta: Meta;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SeoService);
    title = TestBed.inject(Title);
    meta = TestBed.inject(Meta);
  });

  it('updates unique page metadata and canonical URLs', () => {
    service.setPage({
      title: 'About Fortune Mlilo',
      description: 'Software developer portfolio profile.',
      path: '/about'
    });

    expect(title.getTitle()).toBe('About Fortune Mlilo');
    expect(meta.getTag('name="description"')?.content).toBe('Software developer portfolio profile.');
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow');
    expect(meta.getTag('property="og:url"')?.content).toBe(`${SITE_URL}/about`);
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href)
      .toBe(`${SITE_URL}/about`);
    expect(meta.getTag('name="twitter:card"')?.content).toBe('summary_large_image');
  });

  it('removes previous structured data and supports noindex pages', () => {
    service.setPage({
      title: 'Project title',
      description: 'Project description.',
      path: '/projects/example',
      robots: 'noindex, nofollow',
      structuredData: { '@type': 'CreativeWork', name: 'Project title' }
    });
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(document.head.querySelector('#page-json-ld')?.textContent)
      .toContain('"@type":"CreativeWork"');

    service.setPage({ title: 'Admin', description: 'Administration.', path: '/dashboard', robots: 'noindex, nofollow' });
    expect(document.head.querySelector('#page-json-ld')).toBeNull();
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href)
      .toBe(`${SITE_URL}/dashboard`);
  });
});
