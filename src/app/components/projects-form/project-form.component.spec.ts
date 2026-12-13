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
    setEditingProject: jasmine.createSpy('setEditingProject'),
    updateProject: jasmine.createSpy('updateProject').and.returnValue(Promise.resolve())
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

  it('suggests a normalized slug as the title changes until manually edited', () => {
    component.projectForm.get('title')?.setValue('Sun Global Advisory Website');
    component.suggestSlugFromTitle();

    expect(component.projectForm.get('slug')?.value).toBe('sun-global-advisory-website');

    component.projectForm.get('slug')?.setValue('custom-project-name');
    component.onSlugInput();
    component.projectForm.get('title')?.setValue('A Different Title');
    component.suggestSlugFromTitle();

    expect(component.projectForm.get('slug')?.value).toBe('custom-project-name');
  });

  it('includes the normalized slug when updating a project', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProject.calls.reset();
    component.editingId = 'project-1';
    component.projectForm.patchValue({
      title: 'Updated Project',
      slug: 'Updated_Project!!',
      highlight: 'A project highlight',
      description: 'Project description'
    });

    await component.onSubmit();

    expect(portfolioServiceMock.updateProject).toHaveBeenCalledWith(
      jasmine.objectContaining({
        id: 'project-1',
        slug: 'updated-project'
      })
    );
  });

  it('does not submit when the slug is empty', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProject.calls.reset();
    component.editingId = 'project-1';
    component.projectForm.patchValue({
      title: 'Project',
      slug: '',
      highlight: 'A project highlight',
      description: 'Project description'
    });

    await component.onSubmit();

    expect(portfolioServiceMock.updateProject).not.toHaveBeenCalled();
  });
});
