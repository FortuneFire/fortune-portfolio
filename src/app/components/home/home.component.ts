import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router'; // <-- import RouterModule
import { signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { OWNER_IMAGE, OWNER_NAME, SeoService, SITE_URL } from '../../services/seo.service';


@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterModule,MatButtonModule, MatIconModule], // <-- add RouterModule here
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css']
})
export class HomeComponent implements OnInit {
  private readonly seo = inject(SeoService);

  buttons: string[] = [
    'Portfolio',
    'Git Hub',
    'My Blog',
    'Resume'
  ];

  showHidden = signal(false);

  ngOnInit(): void {
    this.seo.setPage({
      title: 'Fortune Mlilo | Software Developer Portfolio',
      description: 'Fortune Mlilo builds web applications, business systems and integrations using Angular, TypeScript, PHP and Python.',
      path: '/',
      image: OWNER_IMAGE,
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Fortune Portfolio',
          url: `${SITE_URL}/`,
          description: 'Software development portfolio of Fortune Mlilo.'
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: OWNER_NAME,
          jobTitle: 'Software Developer',
          url: `${SITE_URL}/about`,
          image: OWNER_IMAGE,
          email: 'fmlilo15@outlook.com',
          address: { '@type': 'PostalAddress', addressLocality: 'Cape Town', addressCountry: 'South Africa' },
          sameAs: [
            'https://github.com/FortuneFire',
            'https://www.linkedin.com/in/fortune-mlilo',
            'https://pronounced.hashnode.dev/'
          ]
        }
      ]
    });
  }

  toggleMenu() {
    this.showHidden.update(v => !v);
  }
}
