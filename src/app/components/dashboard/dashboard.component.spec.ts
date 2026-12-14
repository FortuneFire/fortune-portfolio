import { formatDate } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Timestamp } from '@angular/fire/firestore';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { PortfolioService, Project } from '../../services/portfolio.service';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let projects$: Subject<Project[]>;
  let portfolioService: jasmine.SpyObj<PortfolioService>;

  const project = (title: string, fields: Partial<Project> = {}): Project => ({
    id: title, title, highlight: '', description: '', categories: [], skills: [], ...fields
  });
  const timestamp = (date: string) => Timestamp.fromDate(new Date(date));

  beforeEach(async () => {
    projects$ = new Subject<Project[]>();
    portfolioService = jasmine.createSpyObj('PortfolioService', ['getAdminProjects']);
    portfolioService.getAdminProjects.and.returnValue(projects$.asObservable());
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideRouter([]), { provide: PortfolioService, useValue: portfolioService }]
    }).compileComponents();
    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
  });

  function metrics(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.stat-card'))
      .map(card => {
        const element = card as HTMLElement;
        return (element.querySelector('p')?.textContent?.trim() ?? '')
          + (element.querySelector('h3')?.textContent?.trim() ?? '');
      });
  }

  it('shows loading without presenting invented values', () => {
    expect(portfolioService.getAdminProjects).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Loading project data');
    expect(fixture.nativeElement.textContent).toContain('Loading portfolio overview');
    expect(metrics()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('All systems healthy');
  });

  it('derives counts, last update and five recent projects from one live stream', () => {
    const invalidTimestamp = 'not a timestamp' as unknown as Timestamp;
    const latestUpdate = timestamp('2025-03-10T10:00:00Z');
    projects$.next([
      project('Paint', { published: true, updatedAt: timestamp('2024-01-01T10:00:00Z') }),
      project('Analytics', { published: false, createdAt: timestamp('2024-06-01T10:00:00Z') }),
      project('No Date', { updatedAt: invalidTimestamp }),
      project('Mobile', { published: true, updatedAt: latestUpdate }),
      project('Legacy', { updatedAt: invalidTimestamp, createdAt: timestamp('2024-03-01T10:00:00Z') }),
      project('Older', { published: true, updatedAt: timestamp('2020-01-01T10:00:00Z') }),
      project('New creation', { createdAt: timestamp('2026-01-01T10:00:00Z') })
    ]);
    fixture.detectChanges();

    expect(metrics()).toEqual([
      'Total Projects7',
      'Published Projects3',
      'Draft Projects4',
      `Last Updated${formatDate(latestUpdate.toDate(), 'medium', 'en-US')}`
    ]);
    const rows: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.recent-project'));
    expect(rows.map(row => row.querySelector('.recent-title')?.textContent?.trim()))
      .toEqual(['New creation', 'Mobile', 'Analytics', 'Legacy', 'Paint']);
    expect(rows[0].textContent).toContain('Draft');
    expect(rows[0].textContent).toContain('Created:');
    expect(rows[1].textContent).toContain('Published');
    expect(rows[1].textContent).toContain('Updated:');
    expect(rows[3].textContent).toContain('Created:');
    expect(rows[1].textContent).toContain(formatDate(latestUpdate.toDate(), 'medium', 'en-US'));
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Project data loaded');

    projects$.next([project('Now published', { published: true })]);
    fixture.detectChanges();
    expect(metrics().slice(0, 3)).toEqual(['Total Projects1', 'Published Projects1', 'Draft Projects0']);
    expect(portfolioService.getAdminProjects).toHaveBeenCalledTimes(1);
  });

  it('handles an empty collection and unavailable timestamps', () => {
    projects$.next([]);
    fixture.detectChanges();
    expect(metrics()).toEqual(['Total Projects0', 'Published Projects0', 'Draft Projects0', 'Last UpdatedUnavailable']);
    expect(fixture.nativeElement.textContent).toContain('No projects yet');

    projects$.next([project('Untimed'), project('Bad date', {
      updatedAt: 'invalid' as unknown as Timestamp,
      createdAt: null as unknown as Timestamp
    })]);
    fixture.detectChanges();
    expect(metrics()[3]).toBe('Last UpdatedUnavailable');
    const dates: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.recent-date'));
    expect(dates.map(date => date.textContent?.trim())).toEqual(['Date unavailable', 'Date unavailable']);
  });

  it('sorts equal-second timestamps by nanoseconds and places undated projects last', () => {
    projects$.next([
      project('Untimed'),
      project('Earlier', { updatedAt: new Timestamp(100, 1) }),
      project('Later', { updatedAt: new Timestamp(100, 2) })
    ]);
    fixture.detectChanges();
    const titles: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.recent-title'));
    expect(titles.map(title => title.textContent?.trim())).toEqual(['Later', 'Earlier', 'Untimed']);
  });

  it('reports a retrieval error instead of showing stale counts', () => {
    const log = spyOn(console, 'error');
    projects$.next([project('Loaded')]);
    projects$.error(new Error('Firestore unavailable'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Could not load projects');
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Project data unavailable');
    expect(metrics()).toEqual([]);
    expect(log).toHaveBeenCalled();
  });

  it('keeps project-management, creation and public portfolio links', () => {
    projects$.next([project('Example')]);
    fixture.detectChanges();
    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('a'));
    const hrefs = links.map(link => link.getAttribute('href'));
    expect(hrefs).toContain('/dashboard/manage');
    expect(hrefs).toContain('/dashboard/add');
    expect(hrefs).toContain('/portfolio');
    const recent: HTMLAnchorElement = fixture.nativeElement.querySelector('.recent-project');
    expect(recent.getAttribute('href')).toBe('/dashboard/manage');
    expect(recent.querySelector('.visually-hidden')?.textContent).toContain('Manage project');
    expect(recent.textContent).toContain('Example');
    expect(recent.textContent).toContain('Draft');
    expect(recent.textContent).toContain('Date unavailable');
  });

  it('unsubscribes from the project stream when destroyed', () => {
    expect(projects$.observed).toBeTrue();
    fixture.destroy();
    expect(projects$.observed).toBeFalse();
  });
});
