import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Timestamp } from '@angular/fire/firestore';
import { RouterModule } from '@angular/router';
import { catchError, defer, map, of, startWith } from 'rxjs';

import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PortfolioService, Project } from '../../services/portfolio.service';

interface RecentProject {
  project: Project;
  timestamp: Timestamp | null;
  date: Date | null;
  dateLabel: 'Updated' | 'Created' | 'Date unavailable';
}

type DashboardState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | {
    kind: 'ready';
    total: number;
    published: number;
    drafts: number;
    lastUpdated: Date | null;
    recentProjects: RecentProject[];
  };

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent {
  private readonly portfolioService = inject(PortfolioService);

  // Temporary user data (Future profile system ready)
  user = {
    name: "Fortune Mlilo"
  };

  readonly dashboard$ = defer(() => this.portfolioService.getAdminProjects()).pipe(
    map(projects => createDashboardState(projects)),
    startWith<DashboardState>({ kind: 'loading' }),
    catchError(error => {
      console.error('Error loading dashboard projects:', error);
      return of<DashboardState>({ kind: 'error' });
    })
  );
}

function validTimestamp(value: unknown): Timestamp | null {
  return value instanceof Timestamp
    && Number.isInteger(value.seconds)
    && value.seconds >= -62135596800
    && value.seconds < 253402300800
    && Number.isInteger(value.nanoseconds)
    && value.nanoseconds >= 0
    && value.nanoseconds < 1000000000
    ? value : null;
}

function compareTimestamps(left: Timestamp, right: Timestamp): number {
  return left.seconds - right.seconds || left.nanoseconds - right.nanoseconds;
}

function createDashboardState(projects: Project[]): DashboardState {
  let published = 0;
  let lastUpdated: Timestamp | null = null;
  const recentProjects: RecentProject[] = [];
  for (const project of projects) {
    if (project.published === true) published++;
    const updated = validTimestamp(project.updatedAt);
    const created = validTimestamp(project.createdAt);
    if (updated && (!lastUpdated || compareTimestamps(updated, lastUpdated) > 0)) {
      lastUpdated = updated;
    }
    const timestamp = updated ?? created;
    recentProjects.push({
      project,
      timestamp,
      date: timestamp?.toDate() ?? null,
      dateLabel: updated ? 'Updated' : created ? 'Created' : 'Date unavailable'
    });
  }
  recentProjects.sort((left, right) => {
    if (!left.timestamp) return right.timestamp ? 1 : 0;
    if (!right.timestamp) return -1;
    return compareTimestamps(right.timestamp, left.timestamp);
  });
  return {
    kind: 'ready',
    total: projects.length,
    published,
    drafts: projects.length - published,
    lastUpdated: lastUpdated?.toDate() ?? null,
    recentProjects: recentProjects.slice(0, 5)
  };
}