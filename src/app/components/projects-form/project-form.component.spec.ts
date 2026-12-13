import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ProjectFormComponent } from './project-form.component';
import { PortfolioService } from '../../services/portfolio.service';
import { Storage } from '@angular/fire/storage';

describe('ProjectFormComponent', () => {
  let component: ProjectFormComponent;
  let fixture: ComponentFixture<ProjectFormComponent>;

  const portfolioServiceMock = {
    getProjects: jasmine.createSpy('getProjects').and.returnValue(of([])),
    getEditingProject: jasmine.createSpy('getEditingProject').and.returnValue(null),
    setEditingProject: jasmine.createSpy('setEditingProject')
  };

  const storageMock = {};

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectFormComponent],
      providers: [
        {
          provide: PortfolioService,
          useValue: portfolioServiceMock
        },
        {
          provide: Storage,
          useValue: storageMock
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
