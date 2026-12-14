import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { SeoService, SITE_URL } from '../../services/seo.service';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.css',
})
export class ContactComponent implements OnInit {
  private fb = inject(FormBuilder);
  private readonly seo = inject(SeoService);

  submitted = false;

  ngOnInit(): void {
    this.seo.setPage({
      title: 'Contact Fortune Mlilo | Software Developer',
      description: 'Contact Fortune Mlilo in Cape Town to discuss software development work, web applications, integrations or collaborations.',
      path: '/contact',
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: 'Contact Fortune Mlilo',
        url: `${SITE_URL}/contact`,
        mainEntity: { '@type': 'Person', name: 'Fortune Mlilo', email: 'fmlilo15@outlook.com' }
      }
    });
  }

  contactForm = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    message: ['', [Validators.required, Validators.minLength(10)]],
  });

  get name() {
    return this.contactForm.get('name');
  }

  get email() {
    return this.contactForm.get('email');
  }

  get message() {
    return this.contactForm.get('message');
  }

  onSubmit(): void {
    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      return;
    }

    this.submitted = true;
    this.contactForm.reset();
  }

  sendAnother(): void {
    this.submitted = false;
  }
}
