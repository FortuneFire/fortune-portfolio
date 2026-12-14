import { Component, OnInit, inject } from '@angular/core';
import { OWNER_IMAGE, OWNER_NAME, SeoService, SITE_URL } from '../../services/seo.service';

@Component({
  selector: 'app-about',
  imports: [],
  templateUrl: './about.html',
  styleUrl: './about.css',
})
export class About implements OnInit {
  private readonly seo = inject(SeoService);

  ngOnInit(): void {
    this.seo.setPage({
      title: 'About Fortune Mlilo | Software Developer',
      description: 'Meet Fortune Mlilo, a Cape Town software developer working with Angular, TypeScript, PHP, Python, integrations and cloud hosting.',
      path: '/about',
      image: OWNER_IMAGE,
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        name: 'About Fortune Mlilo',
        url: `${SITE_URL}/about`,
        mainEntity: {
          '@type': 'Person',
          name: OWNER_NAME,
          jobTitle: 'Software Developer',
          image: OWNER_IMAGE,
          url: `${SITE_URL}/about`,
          sameAs: [
            'https://github.com/FortuneFire',
            'https://www.linkedin.com/in/fortune-mlilo',
            'https://pronounced.hashnode.dev/'
          ]
        }
      }
    });
  }
}
