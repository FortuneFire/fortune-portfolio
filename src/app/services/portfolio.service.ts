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
  DocumentData,
  Query,
  Transaction,
  runTransaction,
  serverTimestamp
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

export type ProjectCreationInput = Omit<Project, 'id' | 'published' | 'publishedAt'>;
export type ProjectContentUpdate = Omit<ProjectCreationInput, 'createdAt' | 'updatedAt'>;

@Injectable({
  providedIn: 'root'
})
export class PortfolioService {
  private firestore = inject(Firestore);
  private storage = inject(Storage);

  // ----- GET PROJECTS -----

  getPublishedProjects(): Observable<Project[]> {
    const projects = collection(this.firestore, 'projects');
    return this.readProjectList(query(projects, where('published', '==', true))).pipe(
      map(projects => this.sortProjects(projects))
    );
  }

  getAdminProjects(): Observable<Project[]> {
    return this.readProjectList(collection(this.firestore, 'projects')).pipe(
      map(projects => this.sortProjects(projects))
    );
  }

  protected readProjectList(projects: Query<DocumentData>): Observable<Project[]> {
    return collectionData(projects, { idField: 'id' }) as Observable<Project[]>;
  }

  private sortProjects(projects: Project[]): Project[] {
    return projects.sort((a, b) => {
      const orderA = a.order ?? Number.MAX_SAFE_INTEGER;
      const orderB = b.order ?? Number.MAX_SAFE_INTEGER;

      return orderA - orderB;
    });
  }

  async getPublishedProjectBySlug(slug: string): Promise<Project | null> {
    const normalizedSlug = normalizeProjectSlug(slug);
    if (!normalizedSlug) return null;
    const projects = collection(this.firestore, 'projects');
    const documents = await this.readProjectDocuments(query(
      projects,
      where('slug', '==', normalizedSlug),
      where('published', '==', true)
    ));
    return this.projectFromSlugResults(normalizedSlug, documents);
  }

  async getAdminProjectById(id: string): Promise<Project | null> {
    if (!id) throw new Error('Project ID is required.');
    const snapshot = await this.readProjectById(id);
    return snapshot.exists() ? { ...snapshot.data() as Project, id: snapshot.id } : null;
  }

  protected readProjectById(id: string) {
    return getDoc(doc(this.firestore, 'projects', id));
  }

  protected async readProjectDocuments(
    projects: Query<DocumentData>
  ): Promise<Array<{ id: string; data(): DocumentData }>> {
    return (await getDocs(projects)).docs;
  }

  private projectFromSlugResults(
    slug: string,
    documents: Array<{ id: string; data(): DocumentData }>
  ): Project | null {
    if (documents.length === 0) return null;
    if (documents.length > 1) {
      throw new Error(`Data integrity error: multiple projects have the slug "${slug}".`);
    }
    return { ...documents[0].data() as Project, id: documents[0].id };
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
    const snapshot = await this.readProjectDocuments(slugQuery);
    return snapshot.map(project => project.id);
  }

  // ----- ADD PROJECT -----

  async addProject(project: ProjectCreationInput): Promise<void> {
    const { createdAt, updatedAt } = project;
    await this.addProjectDocument({
      ...this.projectContentData(project),
      ...(createdAt !== undefined && { createdAt }),
      ...(updatedAt !== undefined && { updatedAt }),
      published: false
    });
  }

  protected async addProjectDocument(data: DocumentData): Promise<void> {
    await addDoc(collection(this.firestore, 'projects'), data);
  }

  async updateProjectContent(id: string, content: ProjectContentUpdate): Promise<void> {
    if (!id) throw new Error('Project ID is required.');
    await this.updateProjectDocument(id, this.projectContentData(content));
  }

  protected async updateProjectDocument(id: string, data: DocumentData): Promise<void> {
    await updateDoc(doc(this.firestore, 'projects', id), data);
  }

  private projectContentData(content: ProjectContentUpdate): ProjectContentUpdate {
    const {
      title, highlight, description, categories, skills, slug, keyIMG, gallery, galleryAlt,
      order, liveUrl, githubUrl, seoTitle, seoDescription
    } = content;
    return {
      title, highlight, description, categories, skills,
      ...(slug !== undefined && { slug }),
      ...(keyIMG !== undefined && { keyIMG }),
      ...(gallery !== undefined && { gallery }),
      ...(galleryAlt !== undefined && { galleryAlt }),
      ...(order !== undefined && { order }),
      ...(liveUrl !== undefined && { liveUrl }),
      ...(githubUrl !== undefined && { githubUrl }),
      ...(seoTitle !== undefined && { seoTitle }),
      ...(seoDescription !== undefined && { seoDescription })
    };
  }

  async publishProject(id: string): Promise<void> {
    await this.setProjectPublication(id, true);
  }

  async unpublishProject(id: string): Promise<void> {
    await this.setProjectPublication(id, false);
  }

  private async setProjectPublication(id: string, published: boolean): Promise<void> {
    if (!id) throw new Error('Project ID is required.');
    const projectRef = doc(this.firestore, 'projects', id);
    await this.runProjectTransaction(async transaction => {
      const snapshot = await transaction.get(projectRef);
      if (!snapshot.exists()) throw new Error(`Project not found: ${id}`);
      if (published) {
        if (snapshot.data()['published'] !== true) {
          transaction.update(projectRef, { published: true, publishedAt: serverTimestamp() });
        }
      } else if (snapshot.data()['published'] !== false) {
        transaction.update(projectRef, { published: false });
      }
    });
  }

  protected runProjectTransaction<T>(operation: (transaction: Transaction) => Promise<T>): Promise<T> {
    return runTransaction(this.firestore, operation);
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
