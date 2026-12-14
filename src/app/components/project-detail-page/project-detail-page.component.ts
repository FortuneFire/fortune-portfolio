import { CommonModule } from '@angular/common';
import { AfterViewChecked, ChangeDetectorRef, Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, defer, distinctUntilChanged, exhaustMap, map, of, startWith, Subject, switchMap, tap } from 'rxjs';

import { PortfolioService, Project } from '../../services/portfolio.service';
import { ProjectDetailComponent } from '../project-detail/project-detail.component';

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
    private changeDetector: ChangeDetectorRef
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
