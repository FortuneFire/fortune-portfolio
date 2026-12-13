import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, defer, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';

import { PortfolioService, Project } from '../../services/portfolio.service';
import { ProjectDetailComponent } from '../project-detail/project-detail.component';

type ProjectDetailState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error' }
  | { status: 'loaded'; project: Project };

const loadingState: ProjectDetailState = { status: 'loading' };

@Component({
  selector: 'app-project-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink, ProjectDetailComponent],
  templateUrl: './project-detail-page.component.html',
  styleUrls: ['./project-detail-page.component.css']
})
export class ProjectDetailPageComponent {
  readonly state$ = this.route.paramMap.pipe(
    map(params => params.get('slug') ?? ''),
    distinctUntilChanged(),
    switchMap(slug => defer(() => this.portfolioService.getProjectBySlug(slug)).pipe(
      map((project): ProjectDetailState => project
        ? { status: 'loaded', project }
        : { status: 'not-found' }),
      catchError(error => {
        console.error('Failed to load project:', error);
        return of<ProjectDetailState>({ status: 'error' });
      }),
      startWith(loadingState)
    ))
  );

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private portfolioService: PortfolioService
  ) {}

  get portfolioQueryParams(): { category: string | null } {
    return { category: this.route.snapshot.queryParamMap.get('category') };
  }

  backToPortfolio(): void {
    void this.router.navigate(['/portfolio'], { queryParams: this.portfolioQueryParams });
  }
}
