import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ManageProjectsComponent } from './manage-projects';
import { PortfolioService } from '../../services/portfolio.service';
import { PROJECT_SLUG_CHECK_FAILED_MESSAGE, PROJECT_SLUG_IN_USE_MESSAGE } from '../../services/project-slug';

describe('ManageProjectsComponent', () => {
  let component: ManageProjectsComponent;
  let fixture: ComponentFixture<ManageProjectsComponent>;

  const portfolioServiceMock = {
    getProjects: jasmine.createSpy('getProjects').and.returnValue(of([])),
    isSlugAvailable: jasmine.createSpy('isSlugAvailable').and.returnValue(Promise.resolve(true)),
    updateProject: jasmine.createSpy('updateProject').and.returnValue(Promise.resolve()),
    uploadFile: jasmine.createSpy('uploadFile').and.returnValue(Promise.resolve(''))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ManageProjectsComponent],
      providers: [
        {
          provide: PortfolioService,
          useValue: portfolioServiceMock
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ManageProjectsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    portfolioServiceMock.isSlugAvailable.calls.reset();
    portfolioServiceMock.isSlugAvailable.and.returnValue(Promise.resolve(true));
    portfolioServiceMock.updateProject.calls.reset();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('suggests a slug for projects without one and preserves stored slugs', () => {
    component.editProject({
      id: 'legacy',
      title: 'Legacy Project',
      highlight: '',
      description: '',
      categories: [],
      skills: []
    });

    expect(component.projectForm.get('slug')?.value).toBe('legacy-project');

    component.projectForm.get('title')?.setValue('Renamed Project');
    component.suggestSlugFromTitle();

    expect(component.projectForm.get('slug')?.value).toBe('renamed-project');

    component.editProject({
      id: 'existing',
      title: 'Existing Project',
      slug: 'stable-project-slug',
      highlight: '',
      description: '',
      categories: [],
      skills: []
    });

    expect(component.projectForm.get('slug')?.value).toBe('stable-project-slug');

    component.projectForm.get('title')?.setValue('Changed Title');
    component.suggestSlugFromTitle();

    expect(component.projectForm.get('slug')?.value).toBe('stable-project-slug');
  });

  it('includes the normalized slug when saving project edits', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProject.calls.reset();
    portfolioServiceMock.isSlugAvailable.calls.reset();
    component.editProject({
      id: 'project-1',
      title: 'Project',
      highlight: '',
      description: '',
      categories: [],
      skills: []
    });
    component.projectForm.get('slug')?.setValue('Updated_Project!!');

    await component.saveProject();

    expect(portfolioServiceMock.updateProject).toHaveBeenCalledWith(
      jasmine.objectContaining({
        id: 'project-1',
        slug: 'updated-project'
      })
    );
    expect(portfolioServiceMock.isSlugAvailable).toHaveBeenCalledOnceWith(
      'updated-project',
      'project-1'
    );
  });

  it('does not save project edits when the slug is empty', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProject.calls.reset();
    component.editProject({
      id: 'project-1',
      title: 'Project',
      highlight: '',
      description: '',
      categories: [],
      skills: []
    });
    component.projectForm.get('slug')?.setValue('');

    await component.saveProject();

    expect(portfolioServiceMock.updateProject).not.toHaveBeenCalled();
  });

  it('displays a duplicate slug message and does not update', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProject.calls.reset();
    portfolioServiceMock.isSlugAvailable.calls.reset();
    portfolioServiceMock.isSlugAvailable.and.returnValue(Promise.resolve(false));
    component.editProject({
      id: 'project-1',
      title: 'Project',
      highlight: '',
      description: '',
      categories: [],
      skills: []
    });

    await component.saveProject();
    fixture.detectChanges();

    expect(portfolioServiceMock.updateProject).not.toHaveBeenCalled();
    expect(portfolioServiceMock.isSlugAvailable).toHaveBeenCalledOnceWith(
      'project',
      'project-1'
    );
    expect(fixture.nativeElement.textContent).toContain(PROJECT_SLUG_IN_USE_MESSAGE);
  });

  it('does not save when slug availability cannot be checked', async () => {
    spyOn(window, 'alert');
    spyOn(console, 'error').and.stub();
    portfolioServiceMock.updateProject.calls.reset();
    portfolioServiceMock.isSlugAvailable.calls.reset();
    portfolioServiceMock.isSlugAvailable.and.returnValue(
      Promise.reject(new Error('Firestore unavailable'))
    );
    component.editProject({
      id: 'project-1',
      title: 'Project',
      highlight: '',
      description: '',
      categories: [],
      skills: []
    });

    await component.saveProject();
    fixture.detectChanges();

    expect(portfolioServiceMock.updateProject).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(PROJECT_SLUG_CHECK_FAILED_MESSAGE);
  });
});