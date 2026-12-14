import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { By } from '@angular/platform-browser';

import { ManageProjectsComponent } from './manage-projects';
import { PortfolioService, Project } from '../../services/portfolio.service';
import { Timestamp } from '@angular/fire/firestore';
import { CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { PROJECT_SLUG_CHECK_FAILED_MESSAGE, PROJECT_SLUG_IN_USE_MESSAGE } from '../../services/project-slug';

describe('ManageProjectsComponent', () => {
  let component: ManageProjectsComponent;
  let fixture: ComponentFixture<ManageProjectsComponent>;
  let projectStream: BehaviorSubject<Project[]>;

  const portfolioServiceMock = {
    getAdminProjects: jasmine.createSpy('getAdminProjects'),
    isSlugAvailable: jasmine.createSpy('isSlugAvailable').and.returnValue(Promise.resolve(true)),
    updateProjectContent: jasmine.createSpy('updateProjectContent').and.returnValue(Promise.resolve()),
    uploadFile: jasmine.createSpy('uploadFile').and.returnValue(Promise.resolve('')),
    publishProject: jasmine.createSpy('publishProject'),
    unpublishProject: jasmine.createSpy('unpublishProject'),
    saveProjectOrder: jasmine.createSpy('saveProjectOrder'),
    deleteProject: jasmine.createSpy('deleteProject')
  };

  beforeEach(async () => {
    projectStream = new BehaviorSubject<Project[]>([]);
    portfolioServiceMock.getAdminProjects.calls.reset();
    portfolioServiceMock.getAdminProjects.and.returnValue(projectStream.asObservable());
    portfolioServiceMock.publishProject.calls.reset();
    portfolioServiceMock.unpublishProject.calls.reset();
    portfolioServiceMock.saveProjectOrder.calls.reset();
    portfolioServiceMock.saveProjectOrder.and.resolveTo();
    portfolioServiceMock.deleteProject.calls.reset();
    portfolioServiceMock.deleteProject.and.resolveTo();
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
    portfolioServiceMock.updateProjectContent.calls.reset();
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
    portfolioServiceMock.updateProjectContent.calls.reset();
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

  it('does not save project edits when the slug is empty', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProjectContent.calls.reset();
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

    expect(portfolioServiceMock.updateProjectContent).not.toHaveBeenCalled();
  });

  it('displays a duplicate slug message and does not update', async () => {
    spyOn(window, 'alert');
    portfolioServiceMock.updateProjectContent.calls.reset();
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

    expect(portfolioServiceMock.updateProjectContent).not.toHaveBeenCalled();
    expect(portfolioServiceMock.isSlugAvailable).toHaveBeenCalledOnceWith(
      'project',
      'project-1'
    );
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

    expect(portfolioServiceMock.updateProjectContent).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain(PROJECT_SLUG_CHECK_FAILED_MESSAGE);
  });

  it('updates content without sending stale publication or creation metadata', async () => {
    spyOn(window, 'alert');
    component.editProject({
      id: 'project-1', title: 'Project', slug: 'project',
      highlight: '', description: '', categories: [], skills: [],
      published: true, publishedAt: new Timestamp(10, 0), createdAt: new Timestamp(1, 0),
      updatedAt: new Timestamp(2, 0), order: 4
    });
    await component.saveProject();
    expect(portfolioServiceMock.updateProjectContent).toHaveBeenCalledOnceWith('project-1', {
      title: 'Project', slug: 'project', highlight: '', description: '', categories: [], skills: [],
      keyIMG: '', gallery: []
    });
  });

  function project(id: string | undefined, title: string, published: boolean): Project {
    return { id, title, slug: title.toLowerCase(), highlight: '', description: '', categories: [], skills: [], published };
  }

  function cards(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.project-card'));
  }

  function publicationButton(card: HTMLElement): HTMLButtonElement {
    return card.querySelector<HTMLButtonElement>('.btn-publication')!;
  }

  it('renders thumbnails, summaries and project metadata without losing long content', () => {
    const longTitle = 'Long project title '.repeat(20);
    const longSummary = 'Project summary '.repeat(40);
    projectStream.next([
      { ...project('image', longTitle, true), keyIMG: 'https://example.test/image.png',
        highlight: longSummary, categories: ['Web Development'], skills: ['Angular', 'TypeScript'] },
      { ...project('empty', 'No image', false), description: '<p>Rich <strong>description</strong></p>' }
    ]);
    fixture.detectChanges();
    const image = cards()[0].querySelector<HTMLImageElement>('.project-thumbnail img');
    expect(image?.getAttribute('src')).toBe('https://example.test/image.png');
    expect(image?.getAttribute('alt')).toBe(longTitle);
    expect(cards()[0].querySelector('h3')?.textContent).toBe(longTitle);
    expect(cards()[0].querySelector('.project-highlight')?.textContent).toContain(longSummary);
    expect(cards()[0].textContent).toContain('Web Development');
    expect(cards()[0].textContent).toContain('Angular, TypeScript');
    expect(cards()[1].querySelector('.image-placeholder')?.textContent).toContain('No image');
    expect(cards()[1].querySelector('.project-highlight')?.textContent).toContain('Rich description');
  });

  it('persists drag-and-drop ordering and restores it if saving fails', async () => {
    const initial = [project('a', 'First', true), project('b', 'Second', false), project('c', 'Third', true)];
    projectStream.next(initial);
    await component.dropProject({ previousIndex: 0, currentIndex: 2 } as CdkDragDrop<Project[]>);
    expect(component.projects.map(item => item.id)).toEqual(['b', 'c', 'a']);
    expect(portfolioServiceMock.saveProjectOrder).toHaveBeenCalledOnceWith(jasmine.arrayContaining([
      jasmine.objectContaining({ id: 'b', order: 0 }),
      jasmine.objectContaining({ id: 'c', order: 1 }),
      jasmine.objectContaining({ id: 'a', order: 2 })
    ]));

    spyOn(window, 'alert');
    spyOn(console, 'error');
    portfolioServiceMock.saveProjectOrder.and.rejectWith(new Error('Save failed'));
    await component.dropProject({ previousIndex: 2, currentIndex: 0 } as CdkDragDrop<Project[]>);
    expect(component.projects.map(item => item.id)).toEqual(['b', 'c', 'a']);
    expect(window.alert).toHaveBeenCalledWith('Failed to save project order. Your previous ordering has been restored.');
  });

  it('drags a card by its handle and saves the reordered list', async () => {
    projectStream.next([project('a', 'First', true), project('b', 'Second', false)]);
    fixture.detectChanges();
    const handle = cards()[0].querySelector<HTMLButtonElement>('.project-drag-handle')!;
    const target = cards()[1];
    target.scrollIntoView({ block: 'end' });
    const start = handle.getBoundingClientRect();
    const x = start.left + start.width / 2;
    const y = start.top + start.height / 2;
    const dropped = firstValueFrom(fixture.debugElement.query(By.directive(CdkDropList)).injector.get(CdkDropList).dropped);
    handle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, buttons: 1, detail: 1, clientX: x, clientY: y }));
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, buttons: 1, clientX: x, clientY: y + 10 }));
    const end = target.getBoundingClientRect();
    document.dispatchEvent(new MouseEvent('mousemove', {
      bubbles: true, buttons: 1, clientX: x, clientY: end.bottom - 5
    }));
    document.dispatchEvent(new MouseEvent('mouseup', {
      bubbles: true, button: 0, clientX: x, clientY: end.bottom - 5
    }));
    await dropped;
    expect(portfolioServiceMock.saveProjectOrder).toHaveBeenCalled();
    expect(component.projects.map(item => item.id)).toEqual(['b', 'a']);
  });

  it('reorders with arrow keys, persists the order and announces the result', async () => {
    projectStream.next([project('a', 'First', true), project('b', 'Second', false)]);
    fixture.detectChanges();
    const handle = cards()[0].querySelector<HTMLButtonElement>('.project-drag-handle')!;
    expect(handle.getAttribute('aria-label')).toContain('up and down arrow keys');
    handle.focus();
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.projects.map(item => item.id)).toEqual(['b', 'a']);
    expect(portfolioServiceMock.saveProjectOrder).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('First moved to position 2 of 2');
    expect(document.activeElement).toBe(handle);
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    expect(portfolioServiceMock.saveProjectOrder).toHaveBeenCalledTimes(1);
  });

  it('keeps edit and delete controls connected to their existing workflows', async () => {
    const item = project('a', 'First', false);
    projectStream.next([item]);
    fixture.detectChanges();
    cards()[0].querySelector<HTMLButtonElement>('.btn-edit')!.click();
    fixture.detectChanges();
    expect(component.selectedProject?.id).toBe('a');
    expect(fixture.nativeElement.textContent).toContain('Edit Project');
    component.cancelEdit();
    fixture.detectChanges();

    spyOn(window, 'confirm').and.returnValue(true);
    spyOn(window, 'alert');
    cards()[0].querySelector<HTMLButtonElement>('.btn-delete')!.click();
    await fixture.whenStable();
    expect(window.confirm).toHaveBeenCalled();
    expect(portfolioServiceMock.deleteProject).toHaveBeenCalledOnceWith('a');
    expect(window.alert).toHaveBeenCalledWith('Project deleted successfully.');
  });

  it('loads the admin list and renders accessible publication statuses and actions', () => {
    projectStream.next([project('draft', 'Draft project', false), project('live', 'Live project', true)]);
    fixture.detectChanges();

    expect(portfolioServiceMock.getAdminProjects).toHaveBeenCalled();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(cards()[1].querySelector('.publication-status')?.textContent).toContain('Published');
    expect(publicationButton(cards()[0]).textContent?.trim()).toBe('Publish');
    expect(publicationButton(cards()[0]).getAttribute('aria-label')).toBe('Publish Draft project');
    expect(publicationButton(cards()[1]).getAttribute('aria-label')).toBe('Unpublish Live project');
    expect(publicationButton(cards()[0]).type).toBe('button');
    expect(fixture.nativeElement.querySelector('[role="status"]')?.getAttribute('aria-live')).toBe('polite');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('waits for publish confirmation, including local Firestore emissions, and prevents duplicate requests', async () => {
    const draft = project('draft', 'Draft project', false);
    projectStream.next([draft]);
    let resolve!: () => void;
    portfolioServiceMock.publishProject.and.returnValue(new Promise<void>(r => resolve = r));
    fixture.detectChanges();
    const button = publicationButton(cards()[0]);
    button.click();
    fixture.detectChanges();
    expect(portfolioServiceMock.publishProject).toHaveBeenCalledOnceWith('draft');
    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.textContent?.trim()).toBe('Saving...');
    await component.togglePublication(draft);
    expect(portfolioServiceMock.publishProject).toHaveBeenCalledTimes(1);

    projectStream.next([{ ...draft, published: true, highlight: 'Updated content' }]);
    fixture.detectChanges();
    expect(publicationButton(cards()[0])).toBe(button);
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(cards()[0].textContent).toContain('Updated content');
    projectStream.next([{ ...draft, published: false, highlight: 'Latest content', order: 4 }]);
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Draft');
    resolve();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Published');
    expect(cards()[0].textContent).toContain('Latest content');
    expect(component.projects[0].order).toBe(4);
    expect(publicationButton(cards()[0])).toBe(button);
    expect(publicationButton(cards()[0]).disabled).toBeFalse();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain('published successfully');
  });

  it('unpublishes only after success and retains other project fields', async () => {
    const publishedAt = new Timestamp(100, 0);
    const live = { ...project('live', 'Live project', true), order: 4, publishedAt };
    projectStream.next([live]);
    let resolve!: () => void;
    portfolioServiceMock.unpublishProject.and.returnValue(new Promise<void>(r => resolve = r));
    fixture.detectChanges();
    publicationButton(cards()[0]).click();
    fixture.detectChanges();
    expect(portfolioServiceMock.unpublishProject).toHaveBeenCalledOnceWith('live');
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Published');
    resolve();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(component.projects[0].publishedAt).toBe(publishedAt);
    expect(component.projects[0].order).toBe(4);
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain('unpublished successfully');
  });

  it('restores the latest Firestore status and other fields after a failed request', async () => {
    const draft = project('draft', 'Draft project', false);
    projectStream.next([draft]);
    let reject!: (error: Error) => void;
    portfolioServiceMock.publishProject.and.returnValue(new Promise<void>((_, r) => reject = r));
    spyOn(console, 'error');
    fixture.detectChanges();
    publicationButton(cards()[0]).click();
    const publishedAt = new Timestamp(200, 0);
    projectStream.next([{ ...draft, published: true, publishedAt, highlight: 'Remote update', order: 7 }]);
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(cards()[0].textContent).toContain('Remote update');
    reject(new Error('Permission denied'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Published');
    expect(component.projects[0].publishedAt).toBe(publishedAt);
    expect(component.projects[0].order).toBe(7);
    expect(publicationButton(cards()[0]).disabled).toBeFalse();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Could not publish');
  });

  it('keeps a published project published if unpublishing fails', async () => {
    projectStream.next([project('live', 'Live project', true)]);
    portfolioServiceMock.unpublishProject.and.rejectWith(new Error('Permission denied'));
    spyOn(console, 'error');
    fixture.detectChanges();
    publicationButton(cards()[0]).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Published');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Could not unpublish');
  });

  it('allows separate projects to change publication concurrently', async () => {
    projectStream.next([project('draft', 'Draft project', false), project('live', 'Live project', true)]);
    let resolvePublish!: () => void;
    let resolveUnpublish!: () => void;
    portfolioServiceMock.publishProject.and.returnValue(new Promise<void>(r => resolvePublish = r));
    portfolioServiceMock.unpublishProject.and.returnValue(new Promise<void>(r => resolveUnpublish = r));
    fixture.detectChanges();
    publicationButton(cards()[0]).click();
    fixture.detectChanges();
    expect(publicationButton(cards()[1]).disabled).toBeFalse();
    publicationButton(cards()[1]).click();
    fixture.detectChanges();
    expect(portfolioServiceMock.publishProject).toHaveBeenCalledOnceWith('draft');
    expect(portfolioServiceMock.unpublishProject).toHaveBeenCalledOnceWith('live');
    expect(publicationButton(cards()[0]).disabled).toBeTrue();
    expect(publicationButton(cards()[1]).disabled).toBeTrue();
    resolvePublish();
    await Promise.resolve();
    projectStream.next([project('draft', 'Draft project', true), project('live', 'Live project', false)]);
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Published');
    expect(cards()[1].querySelector('.publication-status')?.textContent).toContain('Published');
    resolveUnpublish();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Published');
    expect(cards()[1].querySelector('.publication-status')?.textContent).toContain('Draft');
  });

  it('reconciles simultaneous success and failure independently', async () => {
    const draft = project('draft', 'Draft project', false);
    const live = project('live', 'Live project', true);
    projectStream.next([draft, live]);
    let resolvePublish!: () => void;
    let rejectUnpublish!: (error: Error) => void;
    portfolioServiceMock.publishProject.and.returnValue(new Promise<void>(r => resolvePublish = r));
    portfolioServiceMock.unpublishProject.and.returnValue(new Promise<void>((_, r) => rejectUnpublish = r));
    spyOn(console, 'error');
    fixture.detectChanges();
    publicationButton(cards()[0]).click();
    publicationButton(cards()[1]).click();
    projectStream.next([
      { ...draft, published: false, highlight: 'Draft changed' },
      { ...live, published: false, highlight: 'Live changed' }
    ]);
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(cards()[1].querySelector('.publication-status')?.textContent).toContain('Published');
    rejectUnpublish(new Error('Conflict'));
    await Promise.resolve();
    fixture.detectChanges();
    expect(cards()[1].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(publicationButton(cards()[0]).disabled).toBeTrue();
    resolvePublish();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cards()[0].querySelector('.publication-status')?.textContent).toContain('Published');
    expect(cards()[0].textContent).toContain('Draft changed');
    expect(cards()[1].querySelector('.publication-status')?.textContent).toContain('Draft');
    expect(cards()[1].textContent).toContain('Live changed');
  });

  it('reports missing or invalid IDs without making a publication request', async () => {
    projectStream.next([project(undefined, 'Missing', false), project('bad/id', 'Invalid', true)]);
    fixture.detectChanges();
    publicationButton(cards()[0]).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('missing or invalid');
    publicationButton(cards()[1]).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Invalid');
    expect(portfolioServiceMock.publishProject).not.toHaveBeenCalled();
    expect(portfolioServiceMock.unpublishProject).not.toHaveBeenCalled();
  });
});