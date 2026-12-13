import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, OnChanges, OnInit, Output, SimpleChanges } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { marked } from 'marked';

import { Project } from '../../services/portfolio.service';

@Component({
  selector: 'app-project-detail',
  standalone: true,
  imports: [CommonModule],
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

  constructor(private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.onWindowScroll();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['project']) {
      this.closeLightbox();
      this.currentLightboxIndex = 0;
      this.selectedLightboxImage = '';
    }
  }

  openLightbox(index: number): void {
    if (!this.project.gallery?.length) return;
    this.currentLightboxIndex = index;
    this.selectedLightboxImage = this.project.gallery[index];
    this.lightboxOpen = true;
  }

  closeLightbox(): void {
    this.lightboxOpen = false;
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
    return this.sanitizer.bypassSecurityTrustHtml(html);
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
