import { CommonModule, DOCUMENT } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { Component, ElementRef, EventEmitter, HostListener, Inject, Input, OnChanges, OnInit, Output, SimpleChanges, ViewChild } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { marked } from 'marked';

import { Project } from '../../services/portfolio.service';

@Component({
  selector: 'app-project-detail',
  standalone: true,
  imports: [CommonModule, A11yModule],
  templateUrl: './project-detail.component.html',
  styleUrls: ['./project-detail.component.css']
})
export class ProjectDetailComponent implements OnChanges, OnInit {
  @Input({ required: true }) project!: Project;
  @Output() back = new EventEmitter<void>();

  lightboxOpen = false;
  currentLightboxIndex = 0;
  selectedLightboxImage = '';
  showBackButton = false;
  private galleryTrigger?: HTMLButtonElement;

  @ViewChild('lightboxClose') set lightboxClose(button: ElementRef<HTMLButtonElement> | undefined) {
    button?.nativeElement.focus();
  }

  constructor(
    private sanitizer: DomSanitizer,
    @Inject(DOCUMENT) private document: Document
  ) {}

  ngOnInit(): void {
    this.onWindowScroll();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['project']) {
      this.closeLightbox(false);
      this.currentLightboxIndex = 0;
      this.selectedLightboxImage = '';
    }
  }

  openLightbox(index: number, trigger?: HTMLButtonElement): void {
    if (!this.project.gallery?.length) return;
    this.galleryTrigger = trigger;
    this.currentLightboxIndex = index;
    this.selectedLightboxImage = this.project.gallery[index];
    this.lightboxOpen = true;
  }

  closeLightbox(restoreFocus = true): void {
    this.lightboxOpen = false;
    if (restoreFocus && this.galleryTrigger?.isConnected) {
      this.galleryTrigger.focus();
    }
    this.galleryTrigger = undefined;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.lightboxOpen) this.closeLightbox();
  }

  galleryDescription(index: number): string {
    return this.project.galleryAlt?.[index]?.trim()
      || `${this.project.title} gallery image ${index + 1} of ${this.project.gallery?.length ?? 0}`;
  }

  prevImage(): void {
    if (!this.project.gallery?.length) return;
    this.currentLightboxIndex =
      (this.currentLightboxIndex - 1 + this.project.gallery.length) %
      this.project.gallery.length;
    this.selectedLightboxImage = this.project.gallery[this.currentLightboxIndex];
  }

  nextImage(): void {
    if (!this.project.gallery?.length) return;
    this.currentLightboxIndex =
      (this.currentLightboxIndex + 1) % this.project.gallery.length;
    this.selectedLightboxImage = this.project.gallery[this.currentLightboxIndex];
  }

  renderMarkdown(text: string | undefined): SafeHtml {
    if (!text) return '';
    const html: string = marked.parse(text, { async: false });
    const template = this.document.createElement('template');
    template.innerHTML = html;
    const headingLevels: Array<{ original: number; level: number }> = [];
    template.content.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(heading => {
      const originalLevel = Number(heading.tagName.substring(1));
      while (headingLevels.length && headingLevels[headingLevels.length - 1].original >= originalLevel) {
        headingLevels.pop();
      }
      const parentLevel = headingLevels.length ? headingLevels[headingLevels.length - 1].level : 2;
      const level = Math.min(6, parentLevel + 1);
      headingLevels.push({ original: originalLevel, level });
      if (level === originalLevel) return;
      const replacement = this.document.createElement(`h${level}`);
      for (const attribute of Array.from(heading.attributes)) {
        replacement.setAttribute(attribute.name, attribute.value);
      }
      while (heading.firstChild) replacement.appendChild(heading.firstChild);
      heading.replaceWith(replacement);
    });
    return this.sanitizer.bypassSecurityTrustHtml(template.innerHTML);
  }

  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    const scrollY =
      window.pageYOffset ||
      document.documentElement.scrollTop ||
      document.body.scrollTop ||
      0;

    this.showBackButton = scrollY > 250;
  }
}
