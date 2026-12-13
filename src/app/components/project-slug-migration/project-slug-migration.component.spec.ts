import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  PortfolioService,
  ProjectSlugMigrationPreview,
  ProjectSlugMigrationResult,
  ProjectSlugMigrationStatus
} from '../../services/portfolio.service';
import { ProjectSlugMigrationComponent } from './project-slug-migration.component';

describe('ProjectSlugMigrationComponent', () => {
  let component: ProjectSlugMigrationComponent;
  let fixture: ComponentFixture<ProjectSlugMigrationComponent>;
  let service: jasmine.SpyObj<PortfolioService>;

  const preview: ProjectSlugMigrationPreview = {
    snapshot: [
      { id: 'a', title: 'Alpha project', slug: null },
      { id: 'b', title: 'Beta project', slug: 'BAD_slug' },
      { id: 'c', title: 'Gamma project', slug: 'shared' },
      { id: 'd', title: 'Delta project', slug: 'shared' },
      { id: 'e', title: '!!!', slug: null },
      { id: 'f', title: '???', slug: 'BAD' },
      { id: 'g', title: '!!!', slug: 'shared' }
    ],
    plan: {
      updates: [
        { id: 'a', from: null, to: 'alpha-project', reason: 'missing' },
        { id: 'b', from: 'BAD_slug', to: 'beta-project', reason: 'invalid' },
        { id: 'd', from: 'shared', to: 'delta-project', reason: 'duplicate' }
      ],
      retained: [{ id: 'c', slug: 'shared' }],
      skipped: [
        { id: 'e', title: '!!!', reason: 'unusable-title' },
        { id: 'f', title: '???', reason: 'unusable-title' },
        { id: 'g', title: '!!!', reason: 'unusable-title' }
      ]
    }
  };

  function result(status: ProjectSlugMigrationStatus): ProjectSlugMigrationResult {
    return {
      status,
      cancelled: status === 'stale-preview' || status === 'invalid-preview',
      plannedUpdateCount: 3,
      plannedDocumentIds: ['a', 'b', 'd'],
      successfulDocumentIds: status === 'partial-failure' ? ['a'] : [],
      skippedDocumentIds: [{ id: 'e', reason: 'unusable-title' }],
      failedBatches: status === 'partial-failure' || status === 'complete-failure'
        ? [{ batchId: 2, documentIds: ['b', 'd'], error: 'Batch failed' }]
        : [],
      errorMessage: status === 'invalid-preview' ? 'Modified plan' : undefined
    };
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(element => element.textContent?.trim() === label);
  }

  async function showPreview(): Promise<void> {
    button('Generate Preview')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<PortfolioService>('PortfolioService', [
      'generateProjectSlugMigrationPreview',
      'confirmProjectSlugMigration'
    ]);
    service.generateProjectSlugMigrationPreview.and.resolveTo(preview);
    service.confirmProjectSlugMigration.and.resolveTo(result('success'));

    await TestBed.configureTestingModule({
      imports: [ProjectSlugMigrationComponent],
      providers: [{ provide: PortfolioService, useValue: service }]
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectSlugMigrationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('generates and displays the preview, including skipped records in reason counts, without migrating', async () => {
    await showPreview();

    const text: string = fixture.nativeElement.textContent;
    const counts = Array.from(fixture.nativeElement.querySelectorAll('dt') as NodeListOf<HTMLElement>)
      .map(term => [term.textContent?.trim(), term.nextElementSibling?.textContent?.trim()]);
    expect(counts).toEqual([
      ['Projects examined', '7'],
      ['Slugs requiring updates', '3'],
      ['Missing slugs', '2'],
      ['Invalid slugs', '2'],
      ['Duplicate slugs', '3'],
      ['Valid slugs retained', '1'],
      ['Unusable titles skipped', '3']
    ]);
    expect(text).toContain('does not write to Firestore');
    expect(text).toContain('Alpha project');
    expect(text).toContain('BAD_slug');
    expect(text).toContain('beta-project');
    expect(text).toContain('duplicate');
    expect(text).toContain('e: Unusable title');
    expect(service.confirmProjectSlugMigration).not.toHaveBeenCalled();
  });

  it('counts only canonical duplicate groups, including retained and skipped records', async () => {
    service.generateProjectSlugMigrationPreview.and.resolveTo({
      snapshot: [
        ...preview.snapshot,
        { id: 'h', title: '!!!', slug: 'unique-slug' },
        { id: 'i', title: '???', slug: 'BAD' }
      ],
      plan: {
        ...preview.plan,
        skipped: [
          ...preview.plan.skipped,
          { id: 'h', title: '!!!', reason: 'unusable-title' },
          { id: 'i', title: '???', reason: 'unusable-title' }
        ]
      }
    });

    await showPreview();

    expect(component.countByReason('duplicate')).toBe(3);
    expect(component.countByReason('missing')).toBe(2);
    expect(component.countByReason('invalid')).toBe(3);
  });

  it('requires a separate confirmation action and passes the generated preview', async () => {
    await showPreview();
    await component.confirmMigration();
    expect(service.confirmProjectSlugMigration).not.toHaveBeenCalled();

    button('Review confirmation')?.click();
    fixture.detectChanges();
    expect(service.confirmProjectSlugMigration).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Confirm applying 3 slug updates');

    button('Confirm migration')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(service.confirmProjectSlugMigration).toHaveBeenCalledOnceWith(preview);
    expect(button('Review confirmation')).toBeUndefined();
  });

  it('lets the user cancel confirmation without migrating', async () => {
    await showPreview();
    button('Review confirmation')?.click();
    fixture.detectChanges();
    button('Cancel')?.click();
    fixture.detectChanges();

    expect(button('Confirm migration')).toBeUndefined();
    expect(button('Review confirmation')).toBeDefined();
    expect(service.confirmProjectSlugMigration).not.toHaveBeenCalled();
  });

  it('disables actions while preview and migration requests are pending', async () => {
    let resolvePreview!: (value: ProjectSlugMigrationPreview) => void;
    service.generateProjectSlugMigrationPreview.and.returnValue(
      new Promise(resolve => resolvePreview = resolve)
    );
    button('Generate Preview')?.click();
    fixture.detectChanges();
    expect(button('Generate Preview')?.disabled).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Processing request');
    resolvePreview(preview);
    await fixture.whenStable();
    fixture.detectChanges();

    let resolveMigration!: (value: ProjectSlugMigrationResult) => void;
    service.confirmProjectSlugMigration.and.returnValue(
      new Promise(resolve => resolveMigration = resolve)
    );
    button('Review confirmation')?.click();
    fixture.detectChanges();
    button('Confirm migration')?.click();
    fixture.detectChanges();
    expect(button('Generate Preview')?.disabled).toBeTrue();
    expect(button('Review confirmation')?.disabled).toBeTrue();
    await component.confirmMigration();
    expect(service.confirmProjectSlugMigration).toHaveBeenCalledTimes(1);
    resolveMigration(result('success'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(button('Generate Preview')?.disabled).toBeFalse();
  });

  const outcomes: Array<{ status: ProjectSlugMigrationStatus; message: string }> = [
    { status: 'success', message: 'Migration completed successfully.' },
    { status: 'completed-with-skipped', message: 'Migration completed with skipped records.' },
    { status: 'stale-preview', message: 'The preview is stale. No migration was applied. Generate a fresh preview.' },
    { status: 'invalid-preview', message: 'The preview is invalid or was modified. No migration was applied. Generate a fresh preview.' },
    { status: 'partial-failure', message: 'Migration partially completed.' },
    { status: 'complete-failure', message: 'Migration failed.' }
  ];

  for (const outcome of outcomes) {
    it(`renders ${outcome.status} and requires a fresh preview`, async () => {
      service.confirmProjectSlugMigration.and.resolveTo(result(outcome.status));
      await showPreview();
      button('Review confirmation')?.click();
      fixture.detectChanges();
      button('Confirm migration')?.click();
      await fixture.whenStable();
      fixture.detectChanges();

      const text: string = fixture.nativeElement.textContent;
      expect(text).toContain(outcome.message);
      expect(text).toContain('e: unusable-title');
      expect(button('Review confirmation')).toBeUndefined();
      expect(button('Confirm migration')).toBeUndefined();
      if (outcome.status === 'partial-failure') {
        expect(text).toContain('Batch 2: Batch failed');
        expect(text).toContain('b, d');
        expect(text).toContain('a');
      }
      if (outcome.status === 'invalid-preview') {
        expect(text).toContain('Modified plan');
      }
    });
  }

  it('only offers confirmation again after regenerating a cancelled preview', async () => {
    service.confirmProjectSlugMigration.and.resolveTo(result('stale-preview'));
    await showPreview();
    button('Review confirmation')?.click();
    fixture.detectChanges();
    button('Confirm migration')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(button('Review confirmation')).toBeUndefined();
    await showPreview();
    expect(service.generateProjectSlugMigrationPreview).toHaveBeenCalledTimes(2);
    expect(button('Review confirmation')).toBeDefined();
    expect(service.confirmProjectSlugMigration).toHaveBeenCalledTimes(1);
  });

  it('handles preview errors and permits retry', async () => {
    spyOn(console, 'error');
    service.generateProjectSlugMigrationPreview.and.rejectWith(new Error('Read failed'));
    await showPreview();

    expect(fixture.nativeElement.textContent).toContain('Could not generate the preview');
    expect(button('Review confirmation')).toBeUndefined();
    expect(button('Generate Preview')?.disabled).toBeFalse();
  });

  it('handles unexpected migration errors and requires a new preview', async () => {
    spyOn(console, 'error');
    service.confirmProjectSlugMigration.and.rejectWith(new Error('Write failed'));
    await showPreview();
    button('Review confirmation')?.click();
    fixture.detectChanges();
    button('Confirm migration')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Some updates may have been applied');
    expect(button('Review confirmation')).toBeUndefined();
    expect(button('Generate Preview')?.disabled).toBeFalse();
  });

  it('does not offer confirmation when there are no updates', async () => {
    service.generateProjectSlugMigrationPreview.and.resolveTo({
      snapshot: [{ id: 'a', title: 'Alpha', slug: 'alpha' }],
      plan: { updates: [], retained: [{ id: 'a', slug: 'alpha' }], skipped: [] }
    });
    await showPreview();

    expect(fixture.nativeElement.textContent).toContain('No slug updates are required');
    expect(button('Review confirmation')).toBeUndefined();
    await component.confirmMigration();
    expect(service.confirmProjectSlugMigration).not.toHaveBeenCalled();
  });
});
