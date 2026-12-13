import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';

import {
  PortfolioService,
  ProjectSlugMigrationPreview,
  ProjectSlugMigrationResult
} from '../../services/portfolio.service';
import { normalizeProjectSlug } from '../../services/project-slug';
import { ProjectSlugMigrationUpdateReason } from '../../services/project-slug-migration';

@Component({
  selector: 'app-project-slug-migration',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './project-slug-migration.component.html',
  styleUrls: ['./project-slug-migration.component.css']
})
export class ProjectSlugMigrationComponent {
  private portfolioService = inject(PortfolioService);

  preview: ProjectSlugMigrationPreview | null = null;
  result: ProjectSlugMigrationResult | null = null;
  error: string | null = null;
  processing = false;
  confirming = false;

  async generatePreview(): Promise<void> {
    if (this.processing) return;

    this.processing = true;
    this.confirming = false;
    this.preview = null;
    this.result = null;
    this.error = null;

    try {
      this.preview = await this.portfolioService.generateProjectSlugMigrationPreview();
    } catch (error) {
      console.error('Error generating project slug migration preview:', error);
      this.error = 'Could not generate the preview. Please try again.';
    } finally {
      this.processing = false;
    }
  }

  requestConfirmation(): void {
    if (!this.processing && this.preview && this.preview.plan.updates.length > 0) {
      this.confirming = true;
    }
  }

  cancelConfirmation(): void {
    if (!this.processing) this.confirming = false;
  }

  async confirmMigration(): Promise<void> {
    if (this.processing || !this.confirming || !this.preview || !this.preview.plan.updates.length) {
      return;
    }

    const preview = this.preview;
    this.processing = true;
    this.confirming = false;
    this.error = null;
    this.result = null;

    try {
      this.result = await this.portfolioService.confirmProjectSlugMigration(preview);
    } catch (error) {
      console.error('Error applying project slug migration:', error);
      this.error = 'Migration could not be completed. Some updates may have been applied. Generate a fresh preview before trying again.';
    } finally {
      this.preview = null;
      this.processing = false;
    }
  }

  titleFor(id: string): string {
    return this.preview?.snapshot.find(project => project.id === id)?.title || 'Not available';
  }

  countByReason(reason: ProjectSlugMigrationUpdateReason): number {
    if (!this.preview) return 0;

    if (reason === 'duplicate') {
      const slugCounts = new Map<string, number>();
      for (const project of this.preview.snapshot) {
        const slug = project.slug;
        if (typeof slug === 'string' && slug.length > 0 && normalizeProjectSlug(slug) === slug) {
          slugCounts.set(slug, (slugCounts.get(slug) ?? 0) + 1);
        }
      }
      return Array.from(slugCounts.values())
        .filter(count => count > 1)
        .reduce((total, count) => total + count, 0);
    }

    const updates = this.preview.plan.updates.filter(update => update.reason === reason).length;
    const snapshotById = new Map(this.preview.snapshot.map(project => [project.id, project]));
    const skipped = this.preview.plan.skipped.filter(skip => {
      const slug = snapshotById.get(skip.id)?.slug;
      if (slug === null || slug === undefined || slug === '') return reason === 'missing';
      if (normalizeProjectSlug(slug) !== slug) return reason === 'invalid';
      return false;
    }).length;

    return updates + skipped;
  }

  get resultMessage(): string {
    switch (this.result?.status) {
      case 'success':
        return 'Migration completed successfully.';
      case 'completed-with-skipped':
        return 'Migration completed with skipped records.';
      case 'stale-preview':
        return 'The preview is stale. No migration was applied. Generate a fresh preview.';
      case 'invalid-preview':
        return 'The preview is invalid or was modified. No migration was applied. Generate a fresh preview.';
      case 'partial-failure':
        return 'Migration partially completed. Some batches failed; generate a fresh preview before retrying.';
      case 'complete-failure':
        return 'Migration failed. No batches were reported as successful; generate a fresh preview before retrying.';
      default:
        return '';
    }
  }
}
