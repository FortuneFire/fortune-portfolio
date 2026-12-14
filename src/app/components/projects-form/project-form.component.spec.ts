import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ProjectFormComponent } from './project-form.component';
import { PortfolioService } from '../../services/portfolio.service';
import { PROJECT_SLUG_CHECK_FAILED_MESSAGE, PROJECT_SLUG_IN_USE_MESSAGE } from '../../services/project-slug';
import { Storage } from '@angular/fire/storage';

describe('ProjectFormComponent', () => {
  let component: ProjectFormComponent;
  let fixture: ComponentFixture<ProjectFormComponent>;

  const portfolioServiceMock = {
    getAdminProjects: jasmine.createSpy('getAdminProjects').and.returnValue(of([])),
    getEditingProject: jasmine.createSpy('getEditingProject').and.returnValue(null),
    setEditingProject: jasmine.createSpy('setEditingProject'),
    isSlugAvailable: jasmine.createSpy('isSlugAvailable').and.returnValue(Promise.resolve(true)),
    addProject: jasmine.createSpy('addProject').and.returnValue(Promise.resolve()),
    updateProjectContent: jasmine.createSpy('updateProjectContent').and.returnValue(Promise.resolve())
  };

  const storageMock = {};

  beforeEach(async () => {
    portfolioServiceMock.getAdminProjects.calls.reset();
    portfolioServiceMock.getAdminProjects.and.returnValue(of([]));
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
    portfolioServiceMock.isSlugAvailable.calls.reset();
    portfolioServiceMock.isSlugAvailable.and.returnValue(Promise.resolve(true));
    portfolioServiceMock.addProject.calls.reset();
    portfolioServiceMock.updateProjectContent.calls.reset();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads admin projects including drafts for the form', () => {
    const draft = {
      id: 'draft', title: 'Draft', highlight: '', description: '',
      categories: ['Draft category'], skills: [], published: false
    };
    portfolioServiceMock.getAdminProjects.and.returnValue(of([draft]));

    component.ngOnInit();

    expect(portfolioServiceMock.getAdminProjects).toHaveBeenCalled();
    expect(component.projects).toEqual([draft]);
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
    portfolioServiceMock.updateProjectContent.calls.reset();
    portfolioServiceMock.isSlugAvailable.calls.reset();
    component.editingId = 'project-1';
    component.projectForm.patchValue({
      title: 'Updated Project',
      slug: 'Updated_Project!!',
      highlight: 'A project highlight',
      description: 'Project description'
    });

    await component.onSubmit();

    expect(portfolioServiceMock.updateProjectContent).toHaveBeenCalledWith(
      'project-1',
      jasmine.objectContaining({
        slug: 'updated-project'
      })
    );
    expect(portfolioServiceMock.isSlugAvailable).toHaveBeenCalledOnceWith(
      'updated-project',
      'project-1'
    );
  });

  it('does not submit when the slug is empty', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProjectContent.calls.reset();
    component.editingId = 'project-1';
    component.projectForm.patchValue({
      title: 'Project',
      slug: '',
      highlight: 'A project highlight',
      description: 'Project description'
    });

    await component.onSubmit();

    expect(portfolioServiceMock.updateProjectContent).not.toHaveBeenCalled();
  });

  it('displays a duplicate slug message and does not update', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProjectContent.calls.reset();
    portfolioServiceMock.isSlugAvailable.calls.reset();
    portfolioServiceMock.isSlugAvailable.and.returnValue(Promise.resolve(false));
    component.editingId = 'project-1';
    component.projectForm.patchValue({
      title: 'Project',
      slug: 'taken-slug',
      highlight: 'A project highlight',
      description: 'Project description'
    });

    await component.onSubmit();
    fixture.detectChanges();

    expect(portfolioServiceMock.updateProjectContent).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(PROJECT_SLUG_IN_USE_MESSAGE);
  });

  it('does not save when slug availability cannot be checked', async () => {
    spyOn(window, 'alert');
    spyOn(console, 'error').and.stub();
    portfolioServiceMock.updateProjectContent.calls.reset();
    portfolioServiceMock.isSlugAvailable.calls.reset();
    portfolioServiceMock.isSlugAvailable.and.returnValue(
      Promise.reject(new Error('Firestore unavailable'))
    );
    component.editingId = 'project-1';
    component.projectForm.patchValue({
      title: 'Project',
      slug: 'candidate-slug',
      highlight: 'A project highlight',
      description: 'Project description'
    });

    await component.onSubmit();
    fixture.detectChanges();

    expect(portfolioServiceMock.updateProjectContent).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(PROJECT_SLUG_CHECK_FAILED_MESSAGE);
  });
});
