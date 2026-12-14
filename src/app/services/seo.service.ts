import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

export const SITE_URL = 'https://fortune-portfolio-b56b3.web.app';
export const OWNER_NAME = 'Fortune Mlilo';
export const OWNER_IMAGE = `${SITE_URL}/assets/images/fortune.png`;

export interface PageSeo {
  title: string;
  description: string;
  path: string;
  image?: string;
  robots?: string;
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  setPage(page: PageSeo): void {
    const canonical = new URL(page.path, SITE_URL).href;
    const image = page.image || OWNER_IMAGE;
    const title = page.title.trim();
    const description = page.description.trim();

    this.title.setTitle(title);
    this.updateMeta('name', 'description', description);
    this.updateMeta('name', 'robots', page.robots || 'index, follow');
    this.updateMeta('property', 'og:site_name', 'Fortune Portfolio');
    this.updateMeta('property', 'og:type', 'website');
    this.updateMeta('property', 'og:title', title);
    this.updateMeta('property', 'og:description', description);
    this.updateMeta('property', 'og:url', canonical);
    this.updateMeta('property', 'og:image', image);
    this.updateMeta('name', 'twitter:card', 'summary_large_image');
    this.updateMeta('name', 'twitter:title', title);
    this.updateMeta('name', 'twitter:description', description);
    this.updateMeta('name', 'twitter:image', image);

    let canonicalLink = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = this.document.createElement('link');
      canonicalLink.rel = 'canonical';
      this.document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonical;

    this.document.head.querySelector('#page-json-ld')?.remove();
    if (page.structuredData) {
      const script = this.document.createElement('script');
      script.id = 'page-json-ld';
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(page.structuredData).replace(/</g, '\\u003c');
      this.document.head.appendChild(script);
    }
  }

  private updateMeta(attribute: 'name' | 'property', key: string, content: string): void {
    this.meta.updateTag({ [attribute]: key, content }, `${attribute}="${key}"`);
  }
}
