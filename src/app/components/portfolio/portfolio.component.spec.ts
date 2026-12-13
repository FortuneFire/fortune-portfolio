import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { PortfolioComponent } from './portfolio.component';
import { PortfolioService, Project } from '../../services/portfolio.service';

describe('PortfolioComponent', () => {
  let component: PortfolioComponent;
  let fixture: ComponentFixture<PortfolioComponent>;

  const portfolioServiceMock = {
    getProjects: jasmine.createSpy('getProjects').and.returnValue(of([]))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortfolioComponent],
      providers: [
        {
          provide: PortfolioService,
          useValue: portfolioServiceMock
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PortfolioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens project details and returns to the filtered grid', () => {
    const projects: Project[] = [
      { title: 'First', highlight: '', description: '', categories: ['Web'], skills: [] },
      { title: 'Second', highlight: '', description: '', categories: ['Design'], skills: [] }
    ];
    component.projects = projects;
    component.onCategoryClick('Web');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.project-card').length).toBe(1);

    fixture.nativeElement.querySelector('.project-card').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-project-detail h1').textContent).toContain('First');
    expect(fixture.nativeElement.querySelector('.projects-grid')).toBeNull();

    fixture.nativeElement.querySelector('app-project-detail .back-link').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-project-detail')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.project-card').length).toBe(1);
    expect(component.selectedFilter).toBe('Web');
  });
});
