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
  Timestamp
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
