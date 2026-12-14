import { CommonModule, DOCUMENT } from '@angular/common';
import { AfterViewChecked, ChangeDetectorRef, Component, ElementRef, inject, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, defer, distinctUntilChanged, exhaustMap, map, of, startWith, Subject, switchMap, tap } from 'rxjs';

import { PortfolioService, Project } from '../../services/portfolio.service';
import { ProjectDetailComponent } from '../project-detail/project-detail.component';
import { OWNER_NAME, SeoService, SITE_URL } from '../../services/seo.service';

type ProjectDetailState =
  | { status: 'loading'; retrying: boolean }
  | { status: 'not-found'; retried: boolean }
  | { status: 'error' }
  | { status: 'loaded'; project: Project; retried: boolean };

@Component({
  selector: 'app-project-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink, ProjectDetailComponent],
  templateUrl: './project-detail-page.component.html',
  styleUrls: ['./project-detail-page.component.css']
})
export class ProjectDetailPageComponent implements AfterViewChecked, OnDestroy {
  @ViewChild('statusCard') private statusCard?: ElementRef<HTMLElement>;
  @ViewChild('projectContent') private projectContent?: ElementRef<HTMLElement>;
  @ViewChild('notFoundHeading') private notFoundHeading?: ElementRef<HTMLElement>;

  private readonly retryRequests = new Subject<void>();
  private readonly document = inject(DOCUMENT);
  private announcementTimer?: ReturnType<typeof setTimeout>;
  private pendingFocus: 'project' | 'not-found' | null = null;
  announcement = '';

  readonly state$ = this.route.paramMap.pipe(
    map(params => params.get('slug') ?? ''),
    distinctUntilChanged(),
    switchMap(slug => this.retryRequests.pipe(
      map(() => true),
      startWith(false),
      exhaustMap(retrying => defer(() => this.portfolioService.getPublishedProjectBySlug(slug)).pipe(
        map((project): ProjectDetailState => project
          ? { status: 'loaded', project, retried: retrying }
          : { status: 'not-found', retried: retrying }),
        catchError(error => {
          console.error('Failed to load project:', error);
          return of<ProjectDetailState>({ status: 'error' });
        }),
        startWith({ status: 'loading' as const, retrying })
      ))
    )),
    tap(state => this.handleState(state))
  );

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private portfolioService: PortfolioService,
    private changeDetector: ChangeDetectorRef,
    private seo: SeoService
  ) {}

  ngAfterViewChecked(): void {
    if (this.pendingFocus === 'project' && this.projectContent) {
      this.projectContent.nativeElement.focus();
      this.pendingFocus = null;
    } else if (this.pendingFocus === 'not-found' && this.notFoundHeading) {
      this.notFoundHeading.nativeElement.focus();
      this.pendingFocus = null;
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.announcementTimer);
  }

  private handleState(state: ProjectDetailState): void {
    const projectSlug = state.status === 'loaded' ? state.project.slug : undefined;
    if (state.status === 'loaded' && typeof projectSlug === 'string' && projectSlug) {
      const project = state.project;
      const path = `/projects/${encodeURIComponent(projectSlug)}`;
      const sourceDescription = project.seoDescription || project.highlight || project.description;
      const template = this.document.createElement('template');
      template.innerHTML = sourceDescription;
      const description = (template.content.textContent || project.title).replace(/\s+/g, ' ').trim().slice(0, 300);
      const structuredData: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'CreativeWork',
        name: project.title,
        description,
        url: `${SITE_URL}${path}`,
        creator: { '@type': 'Person', name: OWNER_NAME, url: `${SITE_URL}/about` }
      };
      if (project.keyIMG) structuredData['image'] = project.keyIMG;
      this.seo.setPage({
        title: project.seoTitle || `${project.title} | Fortune Portfolio`,
        description,
        path,
        image: project.keyIMG,
        structuredData
      });
    } else {
      const slug = this.route.snapshot.paramMap.get('slug') || '';
      this.seo.setPage({
        title: state.status === 'not-found' ? 'Project Not Found | Fortune Portfolio' : 'Project | Fortune Portfolio',
        description: 'Public portfolio project details.',
        path: `/projects/${encodeURIComponent(slug)}`,
        robots: 'noindex, nofollow'
      });
    }

    const statusCard = this.statusCard?.nativeElement;
    const statusHasFocus = !!statusCard && statusCard.contains(statusCard.ownerDocument.activeElement);
    this.pendingFocus = statusHasFocus && state.status === 'loaded' && state.retried
      ? 'project'
      : statusHasFocus && state.status === 'not-found' && state.retried
        ? 'not-found'
        : null;

    const message = state.status === 'loading'
      ? 'Loading project.'
      : state.status === 'loaded'
        ? `Project loaded: ${state.project.title}.`
        : state.status === 'not-found'
          ? 'Project not found.'
          : 'Unable to load project. Please try again.';

    clearTimeout(this.announcementTimer);
    this.announcement = '';
    this.announcementTimer = setTimeout(() => {
      this.announcement = message;
      this.changeDetector.markForCheck();
    }, 0);
  }

  get portfolioQueryParams(): { category: string | null } {
    return { category: this.route.snapshot.queryParamMap.get('category') };
  }

  retry(): void {
    this.retryRequests.next();
  }

  backToPortfolio(): void {
    void this.router.navigate(['/portfolio'], { queryParams: this.portfolioQueryParams });
  }
}
