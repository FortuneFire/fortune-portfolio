import { normalizeProjectSlug } from './project-slug';

export interface ProjectSlugMigrationProject {
  id: string;
  title?: string | null;
  slug?: string | null;
}

export type ProjectSlugMigrationUpdateReason =
  | 'missing'
  | 'invalid'
  | 'duplicate';

export interface ProjectSlugMigrationUpdate {
  id: string;
  from: string | null;
  to: string;
  reason: ProjectSlugMigrationUpdateReason;
}

export interface ProjectSlugMigrationSkip {
  id: string;
  reason: 'unusable-title';
  title: string | null;
}

export interface ProjectSlugMigrationRetained {
  id: string;
  slug: string;
}

export interface ProjectSlugMigrationPlan {
  updates: ProjectSlugMigrationUpdate[];
  skipped: ProjectSlugMigrationSkip[];
  retained: ProjectSlugMigrationRetained[];
}

export function planProjectSlugMigration(
  projects: readonly ProjectSlugMigrationProject[]
): ProjectSlugMigrationPlan {
  const sortedProjects = [...projects].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  );

  const validSlugOwners = new Map<string, ProjectSlugMigrationProject[]>();

  for (const project of sortedProjects) {
    if (isValidProjectSlug(project.slug)) {
      const owners = validSlugOwners.get(project.slug as string) ?? [];
      owners.push(project);
      validSlugOwners.set(project.slug as string, owners);
    }
  }

  const retainedById = new Map<string, string>();
  const reservedSlugs = new Set<string>();

  for (const [slug, owners] of validSlugOwners) {
    const retainedOwner = owners[0];
    retainedById.set(retainedOwner.id, slug);
    reservedSlugs.add(slug);
  }

  const updates: ProjectSlugMigrationUpdate[] = [];
  const skipped: ProjectSlugMigrationSkip[] = [];
  const retained: ProjectSlugMigrationRetained[] = sortedProjects
    .filter(project => retainedById.has(project.id))
    .map(project => ({
      id: project.id,
      slug: retainedById.get(project.id) as string
    }));

  for (const project of sortedProjects) {
    if (retainedById.has(project.id)) {
      continue;
    }

    const reason = getReplacementReason(project, validSlugOwners);
    if (!reason) {
      continue;
    }

    const baseSlug = normalizeProjectSlug(project.title ?? '');
    if (!baseSlug) {
      skipped.push({
        id: project.id,
        reason: 'unusable-title',
        title: project.title ?? null
      });
      continue;
    }

    const proposedSlug = reserveAvailableSlug(baseSlug, reservedSlugs);
    reservedSlugs.add(proposedSlug);
    updates.push({
      id: project.id,
      from: project.slug ?? null,
      to: proposedSlug,
      reason
    });
  }

  return { updates, skipped, retained };
}

export const createProjectSlugMigrationPlan = planProjectSlugMigration;
export const buildProjectSlugMigrationPlan = planProjectSlugMigration;

export type MigrationProject = ProjectSlugMigrationProject;
export type MigrationUpdate = ProjectSlugMigrationUpdate;
export type MigrationSkip = ProjectSlugMigrationSkip;
export type MigrationPlan = ProjectSlugMigrationPlan;

function isValidProjectSlug(slug: string | null | undefined): slug is string {
  return typeof slug === 'string'
    && slug.length > 0
    && normalizeProjectSlug(slug) === slug;
}

function getReplacementReason(
  project: ProjectSlugMigrationProject,
  validSlugOwners: Map<string, ProjectSlugMigrationProject[]>
): ProjectSlugMigrationUpdateReason | null {
  if (
    project.slug === undefined
    || project.slug === null
    || project.slug === ''
  ) {
    return 'missing';
  }

  if (!isValidProjectSlug(project.slug)) {
    return 'invalid';
  }

  return validSlugOwners.has(project.slug) ? 'duplicate' : null;
}

function reserveAvailableSlug(
  baseSlug: string,
  reservedSlugs: ReadonlySet<string>
): string {
  if (!reservedSlugs.has(baseSlug)) {
    return baseSlug;
  }

  let suffix = 2;
  while (reservedSlugs.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }

  return `${baseSlug}-${suffix}`;
}
