import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ManageProjectsComponent } from './manage-projects';
import { PortfolioService } from '../../services/portfolio.service';

describe('ManageProjectsComponent', () => {
  let component: ManageProjectsComponent;
  let fixture: ComponentFixture<ManageProjectsComponent>;

  const portfolioServiceMock = {
    getProjects: jasmine.createSpy('getProjects').and.returnValue(of([])),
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
});