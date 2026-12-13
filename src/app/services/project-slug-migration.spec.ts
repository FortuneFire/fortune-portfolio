import { normalizeProjectSlug } from './project-slug';
import {
  planProjectSlugMigration,
  ProjectSlugMigrationProject
} from './project-slug-migration';

describe('planProjectSlugMigration', () => {
  it('returns an empty plan for an empty input array', () => {
    expect(planProjectSlugMigration([])).toEqual({
      updates: [],
      skipped: [],
      retained: []
    });
  });

  it('retains the lowest lexicographical document ID for duplicate slugs', () => {
    const plan = planProjectSlugMigration([
      { id: 'b', title: 'Beta Project', slug: 'shared-slug' },
      { id: 'a', title: 'Alpha Project', slug: 'shared-slug' }
    ]);

    expect(plan.retained).toEqual([{ id: 'a', slug: 'shared-slug' }]);
    expect(plan.updates).toEqual([
      {
        id: 'b',
        from: 'shared-slug',
        to: 'beta-project',
        reason: 'duplicate'
      }
    ]);
  });

  it('replaces missing and invalid slugs from titles', () => {
    const plan = planProjectSlugMigration([
      { id: 'b', title: 'Beta Website', slug: '  ' },
      { id: 'c', title: 'Café Résumé', slug: 'Bad_Slug' },
      { id: 'a', title: 'Alpha' }
    ]);

    expect(plan.updates).toEqual([
      { id: 'a', from: null, to: 'alpha', reason: 'missing' },
      { id: 'b', from: '  ', to: 'beta-website', reason: 'invalid' },
      { id: 'c', from: 'Bad_Slug', to: 'cafe-resume', reason: 'invalid' }
    ]);
  });

  it('skips unusable titles without using document IDs as fallback slugs', () => {
    const plan = planProjectSlugMigration([
      { id: 'z-document-id', title: '🚀', slug: null },
      { id: 'a-document-id', title: 'Retained Project', slug: 'shared-slug' },
      { id: 'm-document-id', title: ' !!! ', slug: 'shared-slug' }
    ]);

    expect(plan.skipped).toContain(
      jasmine.objectContaining({
        id: 'z-document-id',
        reason: 'unusable-title'
      })
    );
    expect(plan.skipped).toContain(
      jasmine.objectContaining({
        id: 'm-document-id',
        reason: 'unusable-title'
      })
    );
    expect(plan.updates.every(update => normalizeProjectSlug(update.to) === update.to))
      .toBeTrue();
  });

  it('reserves all retained slugs before generating replacements', () => {
    const plan = planProjectSlugMigration([
      { id: 'a', title: 'Portal', slug: 'portal' },
      { id: 'b', title: 'Portal', slug: null },
      { id: 'c', title: 'Portal', slug: 'portal' }
    ]);

    expect(plan.retained).toEqual([{ id: 'a', slug: 'portal' }]);
    expect(plan.updates).toEqual([
      { id: 'b', from: null, to: 'portal-2', reason: 'missing' },
      { id: 'c', from: 'portal', to: 'portal-3', reason: 'duplicate' }
    ]);
  });

  it('resolves generated collisions with -2, -3 and subsequent suffixes', () => {
    const plan = planProjectSlugMigration([
      { id: 'a', title: 'Shared', slug: 'shared' },
      { id: 'b', title: 'Shared', slug: null },
      { id: 'c', title: 'Shared', slug: null },
      { id: 'd', title: 'Shared', slug: 'shared-2' }
    ]);

    expect(plan.updates.map(update => update.to)).toEqual([
      'shared-3',
      'shared-4'
    ]);
  });

  it('is independent of input order', () => {
    const projects: ProjectSlugMigrationProject[] = [
      { id: 'c', title: 'Shared', slug: null },
      { id: 'a', title: 'Alpha', slug: 'alpha' },
      { id: 'b', title: 'Shared', slug: null }
    ];

    expect(planProjectSlugMigration(projects)).toEqual(
      planProjectSlugMigration([...projects].reverse())
    );
  });

  it('is idempotent after applying proposed updates', () => {
    const original: ProjectSlugMigrationProject[] = [
      { id: 'a', title: 'Shared', slug: 'shared' },
      { id: 'b', title: 'Shared', slug: 'shared' },
      { id: 'c', title: 'Third', slug: 'Bad_Slug' }
    ];

    const first = planProjectSlugMigration(original);
    const applied = original.map(project => {
      const update = first.updates.find(candidate => candidate.id === project.id);
      return update ? { ...project, slug: update.to } : project;
    });
    const second = planProjectSlugMigration(applied);

    expect(second.updates).toEqual([]);
  });

  it('does not update unique valid slugs or unusable records', () => {
    const plan = planProjectSlugMigration([
      { id: 'a', title: 'Existing', slug: 'existing-slug' },
      { id: 'b', title: '🚀', slug: null }
    ]);

    expect(plan.retained).toEqual([{ id: 'a', slug: 'existing-slug' }]);
    expect(plan.updates).toEqual([]);
    expect(plan.skipped).toEqual([
      { id: 'b', reason: 'unusable-title', title: '🚀' }
    ]);
  });
});
