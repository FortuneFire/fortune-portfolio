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
    newFixture.destroy();
  });

  it('initializes and updates visibility at the existing 250-pixel threshold', () => {
    const scrollPosition = spyOnProperty(window, 'pageYOffset', 'get').and.returnValue(251);
    const newFixture = TestBed.createComponent(ProjectDetailComponent);
    newFixture.componentRef.setInput('project', project);
    newFixture.detectChanges();
    const button: HTMLButtonElement = newFixture.nativeElement.querySelector('.floating-back-btn');
    expect(button.classList.contains('show')).toBeTrue();

    scrollPosition.and.returnValue(250);
    window.dispatchEvent(new Event('scroll'));
    newFixture.detectChanges();
    expect(button.classList.contains('show')).toBeFalse();

    scrollPosition.and.returnValue(251);
    window.dispatchEvent(new Event('scroll'));
    newFixture.detectChanges();
    expect(button.classList.contains('show')).toBeTrue();
    newFixture.destroy();
  });
});
