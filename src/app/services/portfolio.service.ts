import { Injectable, inject } from '@angular/core';

import {
  Firestore,
  collection,
  collectionData,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  writeBatch,
  query,
  where,
  Timestamp,
  DocumentData
} from '@angular/fire/firestore';

import {
  Storage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from '@angular/fire/storage';

import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { normalizeProjectSlug } from './project-slug';
import {
  planProjectSlugMigration,
  ProjectSlugMigrationPlan,
  ProjectSlugMigrationProject
} from './project-slug-migration';

export interface ProjectSlugMigrationSnapshotEntry {
  id: string;
  title: string | null;
  slug: string | null;
}

export interface ProjectSlugMigrationPreview {
  plan: ProjectSlugMigrationPlan;
  snapshot: ProjectSlugMigrationSnapshotEntry[];
}

export interface ProjectSlugMigrationSkipDetail {
  id: string;
  reason: 'unusable-title';
}

export interface ProjectSlugMigrationFailedBatch {
  batchId: number;
  documentIds: string[];
  error: string;
}

export type ProjectSlugMigrationStatus =
  | 'success'
  | 'completed-with-skipped'
  | 'stale-preview'
  | 'invalid-preview'
  | 'partial-failure'
  | 'complete-failure';

export interface ProjectSlugMigrationResult {
  status: ProjectSlugMigrationStatus;
  cancelled: boolean;
  plannedUpdateCount: number;
  plannedDocumentIds: string[];
  successfulDocumentIds: string[];
  skippedDocumentIds: ProjectSlugMigrationSkipDetail[];
  failedBatches: ProjectSlugMigrationFailedBatch[];
  errorMessage?: string;
}

export interface ProjectSlugMigrationBatch {
  update(documentRef: unknown, data: Record<string, unknown>): void;
  commit(): Promise<void>;
}

// ----- PROJECT MODEL -----

export interface Project {
  // Core fields (existing)
  id?: string;
  title: string;
  highlight: string;
  description: string;
  categories: string[];
  skills: string[];
  keyIMG?: string;
  gallery?: string[];
  galleryAlt?: string[]; // Descriptions correspond to gallery entries by index.
  order?: number;

  // New fields: Slug and publication
  slug?: string;              // URL-friendly identifier
  published?: boolean;        // Publication status
  publishedAt?: Timestamp;    // Timestamp when published

  // New fields: Web presence
  liveUrl?: string;           // Live project URL
  githubUrl?: string;         // GitHub repository URL

  // New fields: SEO metadata
  seoTitle?: string;          // Meta title (defaults to title)
  seoDescription?: string;    // Meta description (defaults to highlight)

  // New fields: Timestamps
  createdAt?: Timestamp;      // Creation timestamp
  updatedAt?: Timestamp;      // Last update timestamp
}

@Injectable({
  providedIn: 'root'
})
export class PortfolioService {
  private firestore = inject(Firestore);
  private storage = inject(Storage);

  // ----- GET PROJECTS -----

  getProjects(): Observable<Project[]> {
    const projectsCollection = collection(this.firestore, 'projects');

    return (collectionData(projectsCollection, {
      idField: 'id'
    }) as Observable<Project[]>).pipe(
      map(projects =>
        projects.sort((a, b) => {
          const orderA = a.order ?? Number.MAX_SAFE_INTEGER;
          const orderB = b.order ?? Number.MAX_SAFE_INTEGER;

          return orderA - orderB;
        })
      )
    );
  }

  async getProjectBySlug(slug: string): Promise<Project | null> {
    const normalizedSlug = normalizeProjectSlug(slug);
    if (!normalizedSlug) return null;

    const documents = await this.findProjectsBySlug(normalizedSlug);
    if (documents.length === 0) return null;
    if (documents.length > 1) {
      throw new Error(`Data integrity error: multiple projects have the slug "${normalizedSlug}".`);
    }

    const project = documents[0];
    return { ...project.data() as Project, id: project.id };
  }

  protected async findProjectsBySlug(
    slug: string
  ): Promise<Array<{ id: string; data(): DocumentData }>> {
    const projectsCollection = collection(this.firestore, 'projects');
    const slugQuery = query(projectsCollection, where('slug', '==', slug));
    const snapshot = await getDocs(slugQuery);
    return snapshot.docs;
  }

  async isSlugAvailable(slug: string, excludeProjectId?: string): Promise<boolean> {
    const normalizedSlug = normalizeProjectSlug(slug);

    if (!normalizedSlug) return false;

    const projectIds = await this.findProjectIdsBySlug(normalizedSlug);

    return projectIds.every(projectId => projectId === excludeProjectId);
  }

  protected async findProjectIdsBySlug(slug: string): Promise<string[]> {
    const projectsCollection = collection(this.firestore, 'projects');
    const slugQuery = query(
      projectsCollection,
      where('slug', '==', slug)
    );
    const snapshot = await getDocs(slugQuery);

    return snapshot.docs.map(project => project.id);
  }

  // ----- SLUG MIGRATION PREVIEW AND EXECUTION -----

  async generateProjectSlugMigrationPreview(): Promise<ProjectSlugMigrationPreview> {
    const snapshot = await this.readProjectSlugMigrationSnapshot();
    const plannerProjects: ProjectSlugMigrationProject[] = snapshot.map(project => ({
      id: project.id,
      title: project.title,
      slug: project.slug
    }));

    return {
      plan: this.planProjectSlugMigrationForSnapshot(plannerProjects),
      snapshot
    };
  }

  async previewProjectSlugMigration(): Promise<ProjectSlugMigrationPreview> {
    return this.generateProjectSlugMigrationPreview();
  }

  async confirmProjectSlugMigration(
    preview: ProjectSlugMigrationPreview
  ): Promise<ProjectSlugMigrationResult> {
    const currentSnapshot = await this.readProjectSlugMigrationSnapshot();

    if (!this.projectSlugMigrationSnapshotMatches(preview.snapshot, currentSnapshot)) {
      return {
        status: 'stale-preview',
        cancelled: true,
        plannedUpdateCount: 0,
        plannedDocumentIds: [],
        successfulDocumentIds: [],
        skippedDocumentIds: [],
        failedBatches: [],
        errorMessage: 'The project collection changed after the preview was generated. Generate a new preview before migrating.'
      };
    }

    const recalculatedPlan = this.planProjectSlugMigrationForSnapshot(
      currentSnapshot.map(project => ({
        id: project.id,
        title: project.title,
        slug: project.slug
      }))
    );

    if (!this.projectSlugMigrationPlansMatch(preview.plan, recalculatedPlan)) {
      return {
        status: 'invalid-preview',
        cancelled: true,
        plannedUpdateCount: recalculatedPlan.updates.length,
        plannedDocumentIds: recalculatedPlan.updates.map(update => update.id),
        successfulDocumentIds: [],
        skippedDocumentIds: recalculatedPlan.skipped.map(skip => ({
          id: skip.id,
          reason: skip.reason
        })),
        failedBatches: [],
        errorMessage: 'The preview plan was modified after generation. Generate a new preview before migrating.'
      };
    }

    if (recalculatedPlan.updates.length === 0) {
      return {
        status: recalculatedPlan.skipped.length > 0
          ? 'completed-with-skipped'
          : 'success',
        cancelled: false,
        plannedUpdateCount: 0,
        plannedDocumentIds: [],
        successfulDocumentIds: [],
        skippedDocumentIds: recalculatedPlan.skipped.map(skip => ({
          id: skip.id,
          reason: skip.reason
        })),
        failedBatches: []
      };
    }

    const successfulDocumentIds: string[] = [];
    const failedBatches: ProjectSlugMigrationFailedBatch[] = [];
    const batchSize = 500;

    for (
      let startIndex = 0;
      startIndex < recalculatedPlan.updates.length;
      startIndex += batchSize
    ) {
      const batchUpdates = recalculatedPlan.updates.slice(startIndex, startIndex + batchSize);
      const batchId = Math.floor(startIndex / batchSize) + 1;
      const documentIds = batchUpdates.map(update => update.id);

      try {
        const batch = this.createProjectSlugMigrationBatch();

        for (const update of batchUpdates) {
          batch.update(
            this.getProjectSlugMigrationDocumentReference(update.id),
            { slug: update.to }
          );
        }

        await batch.commit();
        successfulDocumentIds.push(...documentIds);
      } catch (error) {
        failedBatches.push({
          batchId,
          documentIds,
          error: this.getProjectSlugMigrationErrorMessage(error)
        });
      }
    }

    const skippedDocumentIds = recalculatedPlan.skipped.map(skip => ({
      id: skip.id,
      reason: skip.reason
    }));

    if (failedBatches.length === 0) {
      return {
        status: skippedDocumentIds.length > 0
          ? 'completed-with-skipped'
          : 'success',
        cancelled: false,
        plannedUpdateCount: recalculatedPlan.updates.length,
        plannedDocumentIds: recalculatedPlan.updates.map(update => update.id),
        successfulDocumentIds,
        skippedDocumentIds,
        failedBatches: []
      };
    }

    if (successfulDocumentIds.length === 0) {
      return {
        status: 'complete-failure',
        cancelled: false,
        plannedUpdateCount: recalculatedPlan.updates.length,
        plannedDocumentIds: recalculatedPlan.updates.map(update => update.id),
        successfulDocumentIds,
        skippedDocumentIds,
        failedBatches
      };
    }

    return {
      status: 'partial-failure',
      cancelled: false,
      plannedUpdateCount: recalculatedPlan.updates.length,
      plannedDocumentIds: recalculatedPlan.updates.map(update => update.id),
      successfulDocumentIds,
      skippedDocumentIds,
      failedBatches
    };
  }

  async confirmSlugMigration(
    preview: ProjectSlugMigrationPreview
  ): Promise<ProjectSlugMigrationResult> {
    return this.confirmProjectSlugMigration(preview);
  }

  async applyProjectSlugMigration(
    preview: ProjectSlugMigrationPreview
  ): Promise<ProjectSlugMigrationResult> {
    return this.confirmProjectSlugMigration(preview);
  }

  protected planProjectSlugMigrationForSnapshot(
    projects: readonly ProjectSlugMigrationProject[]
  ): ProjectSlugMigrationPlan {
    return planProjectSlugMigration(projects);
  }

  protected async readProjectSlugMigrationSnapshot(): Promise<ProjectSlugMigrationSnapshotEntry[]> {
    const projectsCollection = collection(this.firestore, 'projects');
    const snapshot = await getDocs(projectsCollection);

    return snapshot.docs
      .map(projectSnapshot => {
        const data = projectSnapshot.data() as Partial<Project>;
        return {
          id: projectSnapshot.id,
          title: typeof data.title === 'string' ? data.title : null,
          slug: typeof data.slug === 'string' ? data.slug : null
        };
      })
      .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  }

  protected createProjectSlugMigrationBatch(): ProjectSlugMigrationBatch {
    return writeBatch(this.firestore) as unknown as ProjectSlugMigrationBatch;
  }

  protected getProjectSlugMigrationDocumentReference(
    documentId: string
  ): unknown {
    return doc(this.firestore, 'projects', documentId);
  }

  private projectSlugMigrationSnapshotMatches(
    previewSnapshot: readonly ProjectSlugMigrationSnapshotEntry[],
    currentSnapshot: readonly ProjectSlugMigrationSnapshotEntry[]
  ): boolean {
    if (previewSnapshot.length !== currentSnapshot.length) {
      return false;
    }

    for (let index = 0; index < previewSnapshot.length; index += 1) {
      const previewProject = previewSnapshot[index];
      const currentProject = currentSnapshot[index];

      if (
        previewProject.id !== currentProject.id
        || previewProject.title !== currentProject.title
        || previewProject.slug !== currentProject.slug
      ) {
        return false;
      }
    }

    return true;
  }

  private projectSlugMigrationPlansMatch(
    suppliedPlan: ProjectSlugMigrationPlan,
    recalculatedPlan: ProjectSlugMigrationPlan
  ): boolean {
    if (
      suppliedPlan.updates.length !== recalculatedPlan.updates.length
      || suppliedPlan.skipped.length !== recalculatedPlan.skipped.length
      || suppliedPlan.retained.length !== recalculatedPlan.retained.length
    ) {
      return false;
    }

    for (let index = 0; index < suppliedPlan.updates.length; index += 1) {
      const supplied = suppliedPlan.updates[index];
      const recalculated = recalculatedPlan.updates[index];

      if (
        supplied.id !== recalculated.id
        || supplied.from !== recalculated.from
        || supplied.to !== recalculated.to
        || supplied.reason !== recalculated.reason
      ) {
        return false;
      }
    }

    for (let index = 0; index < suppliedPlan.skipped.length; index += 1) {
      const supplied = suppliedPlan.skipped[index];
      const recalculated = recalculatedPlan.skipped[index];

      if (
        supplied.id !== recalculated.id
        || supplied.reason !== recalculated.reason
        || supplied.title !== recalculated.title
      ) {
        return false;
      }
    }

    for (let index = 0; index < suppliedPlan.retained.length; index += 1) {
      const supplied = suppliedPlan.retained[index];
      const recalculated = recalculatedPlan.retained[index];

      if (
        supplied.id !== recalculated.id
        || supplied.slug !== recalculated.slug
      ) {
        return false;
      }
    }

    return true;
  }

  private getProjectSlugMigrationErrorMessage(error: unknown): string {
    return error instanceof Error
      ? error.message
      : String(error);
  }

  // ----- ADD PROJECT -----

  async addProject(project: Project): Promise<void> {
    const projectsCollection = collection(this.firestore, 'projects');

    const { id, ...data } = project;

    await addDoc(projectsCollection, data);
  }

  // ----- UPDATE PROJECT -----

  async updateProject(project: Project): Promise<void> {
    if (!project.id) {
      throw new Error('Cannot update project: Project ID is missing.');
    }

    const projectRef = doc(this.firestore, 'projects', project.id);

    const data = {
      title: project.title,
      highlight: project.highlight,
      description: project.description,
      categories: project.categories,
      skills: project.skills,
      ...(project.slug !== undefined && {
        slug: project.slug
      }),
      ...(project.published !== undefined && {
        published: project.published
      }),
      ...(project.publishedAt !== undefined && {
        publishedAt: project.publishedAt
      }),
      ...(project.liveUrl !== undefined && {
        liveUrl: project.liveUrl
      }),
      ...(project.githubUrl !== undefined && {
        githubUrl: project.githubUrl
      }),
      ...(project.seoTitle !== undefined && {
        seoTitle: project.seoTitle
      }),
      ...(project.seoDescription !== undefined && {
        seoDescription: project.seoDescription
      }),
      ...(project.keyIMG !== undefined && {
        keyIMG: project.keyIMG
      }),
      ...(project.gallery !== undefined && {
        gallery: project.gallery
      }),
      ...(project.order !== undefined && {
        order: project.order
      }),
      ...(project.updatedAt !== undefined && {
        updatedAt: project.updatedAt
      })
    };

    await updateDoc(projectRef, data);
  }

  // ----- SAVE PROJECT ORDER -----

  async saveProjectOrder(projects: Project[]): Promise<void> {
    const batch = writeBatch(this.firestore);

    projects.forEach((project, index) => {
      if (!project.id) {
        throw new Error(
          'Cannot save project order: A project ID is missing.'
        );
      }

      const projectRef = doc(this.firestore, 'projects', project.id);

      batch.update(projectRef, {
        order: index
      });
    });

    await batch.commit();
  }

  // ----- DELETE PROJECT AND ASSOCIATED IMAGES -----

  async deleteProject(projectId: string): Promise<void> {
    if (!projectId) {
      throw new Error('Project ID is required.');
    }

    const projectRef = doc(this.firestore, 'projects', projectId);

    // Retrieve project before deleting it
    const projectSnapshot = await getDoc(projectRef);

    if (!projectSnapshot.exists()) {
      throw new Error('Project not found.');
    }

    const project = projectSnapshot.data() as Project;

    // Collect associated image URLs
    const imageUrls = [
      project.keyIMG,
      ...(project.gallery || [])
    ].filter((url): url is string => !!url);

    // Remove duplicate URLs
    const uniqueImageUrls = [...new Set(imageUrls)];

    // Delete images from Firebase Storage
    const results = await Promise.allSettled(
      uniqueImageUrls.map(url => this.deleteFile(url))
    );

    // Report failed image deletions
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(
          `Failed to delete project image: ${uniqueImageUrls[index]}`,
          result.reason
        );
      }
    });

    // Delete Firestore document
    await deleteDoc(projectRef);
  }

  // ----- FILE UPLOAD -----

  async uploadFile(file: File, path: string): Promise<string> {
    const storageRef = ref(this.storage, path);

    await uploadBytes(storageRef, file);

    return getDownloadURL(storageRef);
  }

  // ----- FILE DELETE -----

  async deleteFile(url: string): Promise<void> {
    if (!url) return;

    const storageRef = ref(this.storage, url);

    await deleteObject(storageRef);
  }

  // ----- EDIT STATE -----

  private editingProject: Project | null = null;

  setEditingProject(project: Project | null): void {
    this.editingProject = project;
  }

  getEditingProject(): Project | null {
    return this.editingProject;
  }
}
