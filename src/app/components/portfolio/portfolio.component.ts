import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PortfolioService, Project } from '../../services/portfolio.service';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { SeoService, SITE_URL } from '../../services/seo.service';

@Component({
  selector: 'app-portfolio',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './portfolio.component.html',
  styleUrls: ['./portfolio.component.css'],
})
export class PortfolioComponent implements OnInit, OnDestroy {
  selectedFilter = 'All';

  projects: Project[] = [];
  filteredProjects: Project[] = [];
  project_filter_categories: string[] = [];
  private subscriptions = new Subscription();

  constructor(
    private portfolioService: PortfolioService,
    private route: ActivatedRoute,
    private router: Router,
    private seo: SeoService
  ) {}

  ngOnInit(): void {
    this.seo.setPage({
      title: 'Projects | Fortune Mlilo Portfolio',
      description: 'Browse selected web applications, business systems and software projects by Fortune Mlilo.',
      path: '/portfolio',
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Projects by Fortune Mlilo',
        url: `${SITE_URL}/portfolio`,
        about: { '@type': 'Person', name: 'Fortune Mlilo' }
      }
    });

    // Live subscription to your 'projects' collection
    this.subscriptions.add(this.route.queryParamMap.subscribe(params => {
      this.selectedFilter = params.get('category') || 'All';
      this.applyFilter();
    }));

    this.subscriptions.add(this.portfolioService.getPublishedProjects().subscribe({
      next: (projects) => {

        this.projects = projects;

        // Sync filtered list with new incoming data
        this.applyFilter();

        // Dynamically extract categories for filter tabs
        const categories = projects.flatMap(p => p.categories ?? []);
        this.project_filter_categories = [
          'All',
          ...Array.from(new Set(categories))
        ];
      },
      error: (err) => console.error('❌ Firestore error:', err)
    }));
  }

  onCategoryClick(category: string): void {
    this.selectedFilter = category;
    this.applyFilter();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { category: category === 'All' ? null : category },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  private applyFilter(): void {
    this.filteredProjects = this.selectedFilter === 'All'
      ? this.projects
      : this.projects.filter(p => (p.categories ?? []).includes(this.selectedFilter));
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }
}
