import { TestBed } from '@angular/core/testing';
import { Injectable } from '@angular/core';
import { Firestore } from '@angular/fire/firestore';
import { Storage } from '@angular/fire/storage';

import {
  PortfolioService,
  ProjectSlugMigrationBatch,
  ProjectSlugMigrationSnapshotEntry
} from './portfolio.service';

class MockMigrationBatch implements ProjectSlugMigrationBatch {
  updates: Array<{ documentRef: unknown; data: Record<string, unknown> }> = [];
  commitError: Error | null = null;

  update(documentRef: unknown, data: Record<string, unknown>): void {
    this.updates.push({ documentRef, data });
  }

  async commit(): Promise<void> {
    if (this.commitError) {
      throw this.commitError;
    }
  }
}

@Injectable()
class TestPortfolioService extends PortfolioService {
  projectIds: string[] = [];
  queriedSlugs: string[] = [];
  queryError: Error | null = null;
  slugDocuments: Array<{ id: string; data(): Record<string, unknown> }> = [];
  lookupSlugs: string[] = [];
  lookupError: Error | null = null;
  migrationSnapshot: ProjectSlugMigrationSnapshotEntry[] = [];
  migrationSnapshotReadCount = 0;
  migrationBatches: MockMigrationBatch[] = [];

  protected override async findProjectIdsBySlug(slug: string): Promise<string[]> {
    this.queriedSlugs.push(slug);

    if (this.queryError) {
      throw this.queryError;
    }

    return this.projectIds;
  }

  protected override async findProjectsBySlug(
    slug: string
  ): Promise<Array<{ id: string; data(): Record<string, unknown> }>> {
    this.lookupSlugs.push(slug);
    if (this.lookupError) throw this.lookupError;
    return this.slugDocuments;
  }

  protected override async readProjectSlugMigrationSnapshot(): Promise<ProjectSlugMigrationSnapshotEntry[]> {
    this.migrationSnapshotReadCount += 1;
    return this.migrationSnapshot
      .map(project => ({ ...project }))
      .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }

  protected override createProjectSlugMigrationBatch(): ProjectSlugMigrationBatch {
    const batch = new MockMigrationBatch();
    this.migrationBatches.push(batch);
    return batch;
  }

  protected override getProjectSlugMigrationDocumentReference(
    documentId: string
  ): unknown {
    return { id: documentId };
  }
}

describe('PortfolioService', () => {
  let service: TestPortfolioService;

  const firestoreMock = {};
  const storageMock = {};

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TestPortfolioService,
        {
          provide: Firestore,
          useValue: firestoreMock
        },
        {
          provide: Storage,
          useValue: storageMock
        },
        {
          provide: PortfolioService,
          useExisting: TestPortfolioService
        }
      ]
    });
    service = TestBed.inject(TestPortfolioService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('returns a matching project with its Firestore document ID', async () => {
    const data = {
      id: 'stored-id',
      title: 'My Project',
      highlight: 'Highlight',
      description: 'Description',
      categories: ['Web'],
      skills: ['Angular'],
      slug: 'my-project',
      published: false
    };
    service.slugDocuments = [{ id: 'document-id', data: () => data }];

    await expectAsync(service.getProjectBySlug('my-project'))
      .toBeResolvedTo({ ...data, id: 'document-id' });
  });

  it('returns null when no project matches the slug', async () => {
    await expectAsync(service.getProjectBySlug('unknown-project')).toBeResolvedTo(null);
    expect(service.lookupSlugs).toEqual(['unknown-project']);
  });

  it('returns null without querying for an empty or unusable slug', async () => {
    await expectAsync(service.getProjectBySlug('')).toBeResolvedTo(null);
    await expectAsync(service.getProjectBySlug('  ')).toBeResolvedTo(null);
    await expectAsync(service.getProjectBySlug('🚀')).toBeResolvedTo(null);
    expect(service.lookupSlugs).toEqual([]);
  });

  it('normalizes the slug before querying', async () => {
    await service.getProjectBySlug('  My_Project!!  ');
    expect(service.lookupSlugs).toEqual(['my-project']);
  });

  it('rejects duplicate slug matches as a data-integrity error', async () => {
    service.slugDocuments = [
      { id: 'first', data: () => ({}) },
      { id: 'second', data: () => ({}) }
    ];

    await expectAsync(service.getProjectBySlug('Shared_Slug'))
      .toBeRejectedWithError('Data integrity error: multiple projects have the slug "shared-slug".');
  });

  it('propagates project lookup read errors', async () => {
    const error = new Error('Firestore unavailable');
    service.lookupError = error;
    await expectAsync(service.getProjectBySlug('my-project')).toBeRejectedWith(error);
  });

  it('reports an existing normalized slug as unavailable', async () => {
    service.projectIds = ['other-project'];

    await expectAsync(service.isSlugAvailable(' My_Project ')).toBeResolvedTo(false);

    expect(service.queriedSlugs).toEqual(['my-project']);
  });

  it('reports a slug with no matching projects as available', async () => {
    await expectAsync(service.isSlugAvailable('unique-project')).toBeResolvedTo(true);
  });

  it('does not query Firestore when normalization leaves no slug', async () => {
    await expectAsync(service.isSlugAvailable('🚀')).toBeResolvedTo(false);

    expect(service.queriedSlugs).toEqual([]);
  });

  it('does not count the edited project as a duplicate of its own slug', async () => {
    service.projectIds = ['current-project'];

    await expectAsync(
      service.isSlugAvailable('current-project-slug', 'current-project')
    ).toBeResolvedTo(true);
  });

  it('still rejects an edit when a different project uses the same slug', async () => {
    service.projectIds = ['current-project', 'other-project'];

    await expectAsync(
      service.isSlugAvailable('shared-slug', 'current-project')
    ).toBeResolvedTo(false);
  });

  it('rejects when Firestore cannot check slug availability', async () => {
    const firestoreError = new Error('Firestore unavailable');
    service.queryError = firestoreError;

    await expectAsync(service.isSlugAvailable('project-slug'))
      .toBeRejectedWith(firestoreError);
  });

  it('preview reads all projects and passes them to the migration planner', async () => {
    service.migrationSnapshot = [
      { id: 'b-project', title: 'Beta', slug: null },
      { id: 'a-project', title: 'Alpha', slug: 'alpha' }
    ];
    const plannerSpy = spyOn(
      service as any,
      'planProjectSlugMigrationForSnapshot'
    ).and.callThrough();

    const preview = await service.generateProjectSlugMigrationPreview();

    expect(service.migrationSnapshotReadCount).toBe(1);
    expect(plannerSpy).toHaveBeenCalledOnceWith([
      { id: 'a-project', title: 'Alpha', slug: 'alpha' },
      { id: 'b-project', title: 'Beta', slug: null }
    ]);
    expect(preview.snapshot).toEqual([
      { id: 'a-project', title: 'Alpha', slug: 'alpha' },
      { id: 'b-project', title: 'Beta', slug: null }
    ]);
  });

  it('preview does not create or commit write batches', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];

    await service.generateProjectSlugMigrationPreview();

    expect(service.migrationBatches).toEqual([]);
  });

  it('confirmation re-reads the collection', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();

    await service.confirmProjectSlugMigration(preview);

    expect(service.migrationSnapshotReadCount).toBe(2);
  });

  it('cancels a stale preview when a title changed', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Renamed Alpha', slug: null }
    ];

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('stale-preview');
    expect(result.cancelled).toBeTrue();
    expect(service.migrationBatches).toEqual([]);
  });

  it('cancels a stale preview when a slug changed', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: 'existing-slug' }
    ];

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('stale-preview');
    expect(result.cancelled).toBeTrue();
    expect(service.migrationBatches).toEqual([]);
  });

  it('cancels a stale preview when a project is added', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null },
      { id: 'b-project', title: 'Beta', slug: null }
    ];

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('stale-preview');
    expect(result.cancelled).toBeTrue();
    expect(service.migrationBatches).toEqual([]);
  });

  it('cancels a stale preview when a project is deleted', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null },
      { id: 'b-project', title: 'Beta', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('stale-preview');
    expect(result.cancelled).toBeTrue();
    expect(service.migrationBatches).toEqual([]);
  });

  it('cancels when a proposed slug is modified after preview generation', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();
    preview.plan.updates[0].to = 'attacker-controlled-slug';

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('invalid-preview');
    expect(result.cancelled).toBeTrue();
    expect(service.migrationBatches).toEqual([]);
  });

  it('cancels when an arbitrary document ID is injected into the update list', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();
    preview.plan.updates.push({
      id: 'arbitrary-project',
      from: null,
      to: 'arbitrary',
      reason: 'missing'
    });

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('invalid-preview');
    expect(result.cancelled).toBeTrue();
    expect(service.migrationBatches).toEqual([]);
  });

  it('cancels when skipped or retained records are modified', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: 'alpha' },
      { id: 'b-project', title: '🚀', slug: null }
    ];

    const skippedPreview = await service.generateProjectSlugMigrationPreview();
    skippedPreview.plan.skipped[0].title = 'Modified title';

    const skippedResult =
      await service.confirmProjectSlugMigration(skippedPreview);

    expect(skippedResult.status).toBe('invalid-preview');
    expect(service.migrationBatches).toEqual([]);

    const retainedPreview =
      await service.generateProjectSlugMigrationPreview();
    retainedPreview.plan.retained[0].slug = 'modified-retained-slug';

    const retainedResult =
      await service.confirmProjectSlugMigration(retainedPreview);

    expect(retainedResult.status).toBe('invalid-preview');
    expect(service.migrationBatches).toEqual([]);
  });

  it('an unchanged legitimate preview migrates successfully', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('success');
    expect(result.cancelled).toBeFalse();
    expect(result.successfulDocumentIds).toEqual(['a-project']);
  });

  it('uses the recalculated plan for writes', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();
    const plannerSpy = spyOn(
      service as any,
      'planProjectSlugMigrationForSnapshot'
    ).and.callThrough();

    await service.confirmProjectSlugMigration(preview);

    expect(plannerSpy).toHaveBeenCalledTimes(1);
    expect(service.migrationBatches[0].updates).toEqual([
      {
        documentRef: { id: 'a-project' },
        data: { slug: 'alpha' }
      }
    ]);
  });

  it('updates only the slug field', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();

    await service.confirmProjectSlugMigration(preview);

    expect(service.migrationBatches.length).toBe(1);
    expect(service.migrationBatches[0].updates).toEqual([
      {
        documentRef: { id: 'a-project' },
        data: { slug: 'alpha' }
      }
    ]);
  });

  it('does not write retained or unusable skipped records', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: 'alpha' },
      { id: 'b-project', title: '🚀', slug: null },
      { id: 'c-project', title: 'Charlie', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();

    await service.confirmProjectSlugMigration(preview);

    expect(service.migrationBatches.length).toBe(1);
    expect(service.migrationBatches[0].updates.length).toBe(1);
    expect(service.migrationBatches[0].updates[0].documentRef).toEqual({
      id: 'c-project'
    });
  });

  it('splits more than 500 updates into batches of at most 500', async () => {
    service.migrationSnapshot = Array.from({ length: 501 }, (_, index) => ({
      id: `project-${String(index).padStart(3, '0')}`,
      title: `Project ${index}`,
      slug: null
    }));
    const preview = await service.generateProjectSlugMigrationPreview();

    const result = await service.confirmProjectSlugMigration(preview);

    expect(preview.plan.updates.length).toBe(501);
    expect(service.migrationBatches.length).toBe(2);
    expect(service.migrationBatches[0].updates.length).toBe(500);
    expect(service.migrationBatches[1].updates.length).toBe(1);
    expect(result.status).toBe('success');
  });

  it('reports a failed batch and continues independent batches', async () => {
    service.migrationSnapshot = Array.from({ length: 501 }, (_, index) => ({
      id: `project-${String(index).padStart(3, '0')}`,
      title: `Project ${index}`,
      slug: null
    }));
    const preview = await service.generateProjectSlugMigrationPreview();
    const originalCreate = service[
      'createProjectSlugMigrationBatch'
    ].bind(service);
    spyOn(service as any, 'createProjectSlugMigrationBatch')
      .and.callFake(() => {
        const batch = originalCreate();
        if (service.migrationBatches.length === 1) {
          (service.migrationBatches[0] as MockMigrationBatch).commitError =
            new Error('batch one failed');
        }
        return batch;
      });

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('partial-failure');
    expect(result.successfulDocumentIds.length).toBe(1);
    expect(result.failedBatches.length).toBe(1);
    expect(result.failedBatches[0].batchId).toBe(1);
    expect(result.failedBatches[0].documentIds.length).toBe(500);
    expect(result.failedBatches[0].error).toBe('batch one failed');
  });

  it('returns success for a fully successful migration', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null },
      { id: 'b-project', title: 'Beta', slug: 'bad_slug' }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();

    const result = await service.confirmProjectSlugMigration(preview);

    expect(result.status).toBe('success');
    expect(result.cancelled).toBeFalse();
    expect(result.plannedUpdateCount).toBe(2);
    expect(result.successfulDocumentIds).toEqual([
      'a-project',
      'b-project'
    ]);
    expect(result.failedBatches).toEqual([]);
  });

  it('performs no writes when no updates are required', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: 'alpha' },
      { id: 'b-project', title: '🚀', slug: null }
    ];
    const preview = await service.generateProjectSlugMigrationPreview();

    const result = await service.confirmProjectSlugMigration(preview);

    expect(preview.plan.updates).toEqual([]);
    expect(result.status).toBe('completed-with-skipped');
    expect(result.successfulDocumentIds).toEqual([]);
    expect(service.migrationBatches).toEqual([]);
  });

  it('rerunning after success creates no additional updates', async () => {
    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: null }
    ];
    const firstPreview = await service.generateProjectSlugMigrationPreview();
    const firstResult = await service.confirmProjectSlugMigration(firstPreview);

    expect(firstResult.status).toBe('success');

    service.migrationSnapshot = [
      { id: 'a-project', title: 'Alpha', slug: 'alpha' }
    ];
    const secondPreview = await service.generateProjectSlugMigrationPreview();
    const secondResult = await service.confirmProjectSlugMigration(secondPreview);

    expect(secondPreview.plan.updates).toEqual([]);
    expect(secondResult.status).toBe('success');
    expect(service.migrationBatches.length).toBe(1);
  });
});
