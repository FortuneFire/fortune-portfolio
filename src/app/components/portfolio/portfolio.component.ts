import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PortfolioService, Project } from '../../services/portfolio.service';
import { HostListener } from '@angular/core';
import { ProjectDetailComponent } from '../project-detail/project-detail.component';

@Component({
  selector: 'app-portfolio',
  standalone: true,
  imports: [CommonModule, ProjectDetailComponent],
  templateUrl: './portfolio.component.html',
  styleUrls: ['./portfolio.component.css'],
})
export class PortfolioComponent implements OnInit, OnDestroy {
  selectedCard: Project | null = null;
  selectedFilter = 'All';
  filterMenuOpen = false;

  projects: Project[] = [];
  filteredProjects: Project[] = [];
  project_filter_categories: string[] = [];
  private portfolioSubscription: any;

  constructor(private portfolioService: PortfolioService) {}

  ngOnInit(): void {
    // Live subscription to your 'projects' collection
    this.portfolioSubscription = this.portfolioService.getProjects().subscribe({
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
    });
  }

  toggleFilterMenu(): void {
    this.filterMenuOpen = !this.filterMenuOpen;
  }

  onCategoryClick(category: string): void {
    this.selectedFilter = category;
    this.filterMenuOpen = false;
    this.applyFilter();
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

  onCardClick(project: Project): void {
    this.selectedCard = project;
  }

  backToCards(): void {
    this.selectedCard = null;
  }

ngOnDestroy(): void {
  // Clean up subscription to prevent memory leak
  if (this.portfolioSubscription) {
    this.portfolioSubscription.unsubscribe();
  }
}

}
