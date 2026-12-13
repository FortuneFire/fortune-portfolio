import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Project } from '../../services/portfolio.service';
import { ProjectDetailComponent } from './project-detail.component';

describe('ProjectDetailComponent', () => {
  let component: ProjectDetailComponent;
  let fixture: ComponentFixture<ProjectDetailComponent>;
  const project: Project = {
    id: 'project-1',
    title: 'Example Project',
    highlight: 'Example highlight',
    description: 'A **bold** description.',
    categories: ['Web'],
    skills: ['Angular', 'TypeScript'],
    keyIMG: 'https://example.com/hero.jpg',
    gallery: ['https://example.com/one.jpg', 'https://example.com/two.jpg'],
    liveUrl: 'https://example.com',
    githubUrl: 'https://github.com/example/project'
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectDetailComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectDetailComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('project', project);
    fixture.detectChanges();
  });

  it('creates and renders project content, images and technologies', () => {
    const element: HTMLElement = fixture.nativeElement;
    expect(component).toBeTruthy();
    expect(element.querySelector('h1')?.textContent).toContain('Example Project');
    expect(element.querySelector('.hero-subtitle')?.textContent).toContain('Example highlight');
    expect(element.querySelector('.project-description strong')?.textContent).toBe('bold');
    expect(element.querySelector('.quick-info')?.textContent).toContain('Web');
    expect(element.querySelector('.tech-stack')?.textContent).toContain('Angular');
    expect(element.querySelector<HTMLImageElement>('.hero-image img')?.src)
      .toBe('https://example.com/hero.jpg');
    expect(element.querySelector<HTMLImageElement>('.preview-card img')?.src)
      .toBe('https://example.com/hero.jpg');
    expect(element.textContent).toContain('Development Focus');
    expect(element.querySelector<HTMLAnchorElement>('.project-cta a')?.getAttribute('href')).toBe('/contact');
  });

  it('shows live and GitHub links when present', () => {
    const links = fixture.nativeElement.querySelectorAll('.hero-actions a') as NodeListOf<HTMLAnchorElement>;
    expect(links.length).toBe(2);
    expect(links[0].href).toBe('https://example.com/');
    expect(links[1].href).toBe('https://github.com/example/project');
  });

  it('uses the existing fallbacks and hides optional links when absent', () => {
    fixture.componentRef.setInput('project', {
      ...project, highlight: '', keyIMG: undefined, gallery: [], liveUrl: undefined, githubUrl: undefined
    });
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('.hero-subtitle')?.textContent).toContain('A modern digital solution');
    expect(element.querySelector<HTMLImageElement>('.hero-image img')?.src).toBe('https://picsum.photos/1200/800');
    expect(element.querySelector<HTMLImageElement>('.preview-card img')?.src).toBe('https://picsum.photos/600/800');
    expect(element.querySelector('.hero-actions a')).toBeNull();
    expect(element.querySelector('.gallery-section')).toBeNull();
  });

  it('opens the gallery lightbox, navigates with wrapping, and closes it', () => {
    const element: HTMLElement = fixture.nativeElement;
    const images = element.querySelectorAll<HTMLImageElement>('.gallery-item img');
    expect(images.length).toBe(2);
    expect(images[0].src).toBe('https://example.com/one.jpg');
    images[0].click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLImageElement>('.lightbox-content img')?.src)
      .toBe('https://example.com/one.jpg');

    element.querySelector<HTMLButtonElement>('.nav-btn.left')?.click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLImageElement>('.lightbox-content img')?.src)
      .toBe('https://example.com/two.jpg');

    element.querySelector<HTMLButtonElement>('.nav-btn.right')?.click();
    fixture.detectChanges();
    expect(element.querySelector<HTMLImageElement>('.lightbox-content img')?.src)
      .toBe('https://example.com/one.jpg');

    element.querySelector<HTMLButtonElement>('.close-btn')?.click();
    fixture.detectChanges();
    expect(element.querySelector('.lightbox')).toBeNull();
  });

  it('provides image-specific descriptions and keyboard-accessible gallery controls', () => {
    fixture.componentRef.setInput('project', {
      ...project, galleryAlt: ['Dashboard with revenue chart', 'Settings panel']
    });
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const thumbnails = element.querySelectorAll<HTMLButtonElement>('button.gallery-item');
    expect(thumbnails.length).toBe(2);
    expect(thumbnails[0].getAttribute('aria-label')).toBe('View Dashboard with revenue chart');
    expect(thumbnails[1].querySelector('img')?.getAttribute('alt')).toBe('Settings panel');
    thumbnails[0].focus();
    expect(document.activeElement).toBe(thumbnails[0]);
    thumbnails[0].click();
    fixture.detectChanges();

    const close = element.querySelector<HTMLButtonElement>('.close-btn');
    expect(element.querySelector('[role="dialog"]')?.getAttribute('aria-modal')).toBe('true');
    expect(close?.getAttribute('aria-label')).toBe('Close gallery');
    expect(element.querySelector('.nav-btn.left')?.getAttribute('aria-label')).toBe('Previous image');
    expect(element.querySelector('.nav-btn.right')?.getAttribute('aria-label')).toBe('Next image');
    expect(element.querySelector('.lightbox img')?.getAttribute('alt')).toBe('Dashboard with revenue chart');
    expect(document.activeElement).toBe(close);
    element.querySelector<HTMLButtonElement>('.nav-btn.right')?.click();
    fixture.detectChanges();
    expect(element.querySelector('.lightbox img')?.getAttribute('alt')).toBe('Settings panel');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(element.querySelector('.lightbox')).toBeNull();
    expect(document.activeElement).toBe(thumbnails[0]);
  });

  it('distinguishes gallery images when descriptions are unavailable', () => {
    const images = fixture.nativeElement.querySelectorAll('.gallery-item img') as NodeListOf<HTMLImageElement>;
    expect(images[0].alt).toBe('Example Project gallery image 1 of 2');
    expect(images[1].alt).toBe('Example Project gallery image 2 of 2');
  });

  it('keeps one page heading and nests markdown and HTML description headings', () => {
    fixture.componentRef.setInput('project', {
      ...project,
      description: '# Markdown title\n\n### Deep section\n\n### Another section\n\n<h1 id="html-title">HTML title</h1><h3>HTML section</h3>'
    });
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelectorAll('h1').length).toBe(1);
    expect(element.querySelector('.content-block > h2')?.textContent).toContain('About the Project');
    const headings = element.querySelectorAll('.project-description h3, .project-description h4');
    expect(Array.from(headings).map(heading => heading.tagName)).toEqual(['H3', 'H4', 'H4', 'H3', 'H4']);
    expect(element.querySelector('.project-description h3#html-title')?.textContent).toBe('HTML title');
  });

  it('closes the lightbox when the project input changes', () => {
    component.openLightbox(0);
    fixture.detectChanges();
    fixture.componentRef.setInput('project', { ...project, title: 'Another project' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.lightbox')).toBeNull();
  });

  it('emits back from both portfolio controls', () => {
    const back = spyOn(component.back, 'emit');
    const element: HTMLElement = fixture.nativeElement;
    element.querySelector<HTMLButtonElement>('.back-link')?.click();
    component.showBackButton = true;
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('.floating-back-btn')?.click();
    expect(back).toHaveBeenCalledTimes(2);
  });

  it('initializes the floating back button as hidden at the top of the page', () => {
    spyOnProperty(window, 'pageYOffset', 'get').and.returnValue(0);
    spyOnProperty(document.documentElement, 'scrollTop', 'get').and.returnValue(0);
    spyOnProperty(document.body, 'scrollTop', 'get').and.returnValue(0);
    const newFixture = TestBed.createComponent(ProjectDetailComponent);
    newFixture.componentRef.setInput('project', project);
    newFixture.detectChanges();

    expect(newFixture.nativeElement.querySelector('.floating-back-btn').classList.contains('show'))
      .toBeFalse();
    expect(newFixture.nativeElement.querySelector('.floating-back-btn').disabled).toBeTrue();
    newFixture.destroy();
  });

  it('initializes and updates visibility at the existing 250-pixel threshold', () => {
    const scrollPosition = spyOnProperty(window, 'pageYOffset', 'get').and.returnValue(251);
    const newFixture = TestBed.createComponent(ProjectDetailComponent);
    newFixture.componentRef.setInput('project', project);
    newFixture.detectChanges();
    const button: HTMLButtonElement = newFixture.nativeElement.querySelector('.floating-back-btn');
    expect(button.classList.contains('show')).toBeTrue();
    expect(button.disabled).toBeFalse();

    scrollPosition.and.returnValue(250);
    window.dispatchEvent(new Event('scroll'));
    newFixture.detectChanges();
    expect(button.classList.contains('show')).toBeFalse();
    expect(button.disabled).toBeTrue();

    scrollPosition.and.returnValue(251);
    window.dispatchEvent(new Event('scroll'));
    newFixture.detectChanges();
    expect(button.classList.contains('show')).toBeTrue();
    expect(button.disabled).toBeFalse();
    newFixture.destroy();
  });
});
