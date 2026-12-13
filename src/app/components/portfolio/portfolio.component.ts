import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PortfolioService, Project } from '../../services/portfolio.service';
import { HostListener } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-portfolio',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './portfolio.component.html',
  styleUrls: ['./portfolio.component.css'],
})
export class PortfolioComponent implements OnInit, OnDestroy {
  selectedFilter = 'All';
  filterMenuOpen = false;

  projects: Project[] = [];
  filteredProjects: Project[] = [];
  project_filter_categories: string[] = [];
  private subscriptions = new Subscription();

  constructor(
    private portfolioService: PortfolioService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    // Live subscription to your 'projects' collection
    this.subscriptions.add(this.route.queryParamMap.subscribe(params => {
      this.selectedFilter = params.get('category') || 'All';
      this.applyFilter();
    }));

    this.subscriptions.add(this.portfolioService.getProjects().subscribe({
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

  toggleFilterMenu(): void {
    this.filterMenuOpen = !this.filterMenuOpen;
  }

  onCategoryClick(category: string): void {
    this.selectedFilter = category;
    this.filterMenuOpen = false;
    this.applyFilter();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { category: category === 'All' ? null : category },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  @HostListener('document:click')
  closeFilterMenu(): void {
    this.filterMenuOpen = false;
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
