import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Firestore } from '@angular/fire/firestore';
import { FirebaseApp, deleteApp, initializeApp } from 'firebase/app';
import {
  DocumentData,
  DocumentSnapshot,
  Query,
  Timestamp,
  Transaction,
  collection,
  doc,
  getFirestore,
  query,
  queryEqual,
  serverTimestamp,
  where
} from 'firebase/firestore';
import { Storage } from '@angular/fire/storage';
import { firstValueFrom, of } from 'rxjs';
import { PortfolioService, Project, ProjectContentUpdate } from './portfolio.service';

@Injectable()
class TestPublicationService extends PortfolioService {
  lastQuery: Query<DocumentData> | null = null;
  projects: Project[] = [];
  documents: Array<{ id: string; data(): DocumentData }> = [];
  documentResults?: (projects: Query<DocumentData>) => Array<{ id: string; data(): DocumentData }>;
  documentReadError: Error | null = null;
  document: jasmine.SpyObj<DocumentSnapshot<DocumentData>> =
    jasmine.createSpyObj('DocumentSnapshot', ['exists', 'data'], { id: 'document-id' });
  requestedId: string | null = null;
  added: DocumentData | null = null;
  updated: { id: string; data: DocumentData } | null = null;
  transaction = jasmine.createSpyObj<Transaction>('Transaction', ['get', 'update']);
  transactionRuns = 0;
  retryBeforeCommit?: () => void;

  protected override readProjectList(projects: Query<DocumentData>) {
    this.lastQuery = projects;
    return of([...this.projects]);
  }

  protected override async readProjectDocuments(projects: Query<DocumentData>) {
    this.lastQuery = projects;
    if (this.documentReadError) throw this.documentReadError;
    return this.documentResults ? this.documentResults(projects) : this.documents;
  }

  protected override async readProjectById(id: string): Promise<DocumentSnapshot<DocumentData>> {
    this.requestedId = id;
    return this.document;
  }

  protected override async addProjectDocument(data: DocumentData): Promise<void> {
    this.added = data;
  }

  protected override async updateProjectDocument(id: string, data: DocumentData): Promise<void> {
    this.updated = { id, data };
  }

  protected override async runProjectTransaction<T>(operation: (transaction: Transaction) => Promise<T>): Promise<T> {
    this.transactionRuns++;
    const result = await operation(this.transaction);
    if (this.retryBeforeCommit) {
      this.retryBeforeCommit();
      return operation(this.transaction);
    }
    return result;
  }
}

describe('PortfolioService publication APIs', () => {
  let app: FirebaseApp;
  let firestore: Firestore;
  let service: TestPublicationService;
  const content: ProjectContentUpdate = {
    title: 'Project', highlight: 'Highlight', description: 'Description',
    categories: ['Web'], skills: ['Angular'], slug: 'project'
  };

  beforeAll(() => {
    app = initializeApp({ projectId: 'publication-unit-test', apiKey: 'test', appId: 'test' }, 'publication-unit-test');
    firestore = getFirestore(app);
  });

  afterAll(async () => {
    await deleteApp(app);
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TestPublicationService,
        { provide: Firestore, useValue: firestore },
        { provide: Storage, useValue: {} }
      ]
    });
    service = TestBed.inject(TestPublicationService);
    service.document.exists.and.returnValue(true);
    service.document.data.and.returnValue({ ...content, published: false });
    service.transaction.get.and.resolveTo(service.document);
    service.transaction.update.and.returnValue(service.transaction);
  });

  it('queries published projects only and preserves ordering', async () => {
    service.projects = [
      { ...content, id: 'last' },
      { ...content, id: 'second', order: 2 },
      { ...content, id: 'first', order: 1 }
    ];
    const result = await firstValueFrom(service.getPublishedProjects());
    expect(result.map(project => project.id)).toEqual(['first', 'second', 'last']);
    expect(queryEqual(service.lastQuery!, query(collection(firestore, 'projects'), where('published', '==', true))))
      .toBeTrue();
  });

  it('queries all admin projects including drafts with the same ordering', async () => {
    service.projects = [
      { ...content, id: 'draft', published: false, order: 2 },
      { ...content, id: 'public', published: true, order: 1 }
    ];
    const result = await firstValueFrom(service.getAdminProjects());
    expect(result.map(project => project.id)).toEqual(['public', 'draft']);
    expect(queryEqual(service.lastQuery!, collection(firestore, 'projects'))).toBeTrue();
  });

  it('looks up published projects using both slug and publication filters', async () => {
    service.documents = [{ id: 'published-id', data: () => ({ ...content, id: 'stored-id', published: true }) }];
    const result = await service.getPublishedProjectBySlug('  My_Project! ');
    expect(result).toEqual({ ...content, id: 'published-id', published: true });
    expect(queryEqual(service.lastQuery!, query(collection(firestore, 'projects'),
      where('slug', '==', 'my-project'), where('published', '==', true)))).toBeTrue();
    service.documents = [];
    await expectAsync(service.getPublishedProjectBySlug('unknown')).toBeResolvedTo(null);
    service.lastQuery = null;
    await expectAsync(service.getPublishedProjectBySlug('')).toBeResolvedTo(null);
    await expectAsync(service.getPublishedProjectBySlug('  ')).toBeResolvedTo(null);
    await expectAsync(service.getPublishedProjectBySlug('🚀')).toBeResolvedTo(null);
    expect(service.lastQuery).toBeNull();
  });

  it('returns null for a draft when the public query excludes unpublished projects', async () => {
    const draft = { id: 'draft-id', data: () => ({ ...content, slug: 'draft', published: false }) };
    const publishedQuery = query(collection(firestore, 'projects'),
      where('slug', '==', 'draft'), where('published', '==', true));
    service.documentResults = requested => queryEqual(requested, publishedQuery) ? [] : [draft];

    await expectAsync(service.getPublishedProjectBySlug('draft')).toBeResolvedTo(null);
    expect(queryEqual(service.lastQuery!, publishedQuery)).toBeTrue();
  });

  it('propagates published slug lookup read errors', async () => {
    const error = new Error('Firestore unavailable');
    service.documentReadError = error;
    await expectAsync(service.getPublishedProjectBySlug('my-project')).toBeRejectedWith(error);
  });

  it('rejects duplicate published slug results', async () => {
    service.documents = [{ id: 'a', data: () => ({}) }, { id: 'b', data: () => ({}) }];
    await expectAsync(service.getPublishedProjectBySlug('shared'))
      .toBeRejectedWithError('Data integrity error: multiple projects have the slug "shared".');
  });

  it('retrieves draft projects by document ID and returns null for missing documents', async () => {
    await expectAsync(service.getAdminProjectById('document-id'))
      .toBeResolvedTo({ ...content, published: false, id: 'document-id' });
    expect(service.requestedId).toBe('document-id');
    service.document.exists.and.returnValue(false);
    await expectAsync(service.getAdminProjectById('missing')).toBeResolvedTo(null);
    await expectAsync(service.getAdminProjectById('')).toBeRejectedWithError('Project ID is required.');
  });

  it('creates a draft and strips supplied publication metadata and ID', async () => {
    const createdAt = new Timestamp(45, 0);
    const updatedAt = new Timestamp(67, 0);
    const supplied: Project = {
      ...content, id: 'caller-id', published: true, publishedAt: new Timestamp(123, 0),
      createdAt, updatedAt
    };
    await service.addProject(supplied);
    expect(service.added).toEqual({ ...content, createdAt, updatedAt, published: false });
  });

  it('updates content without writing publication or creation metadata even if supplied', async () => {
    const supplied: Project = {
      ...content, id: 'caller-id', published: true, publishedAt: new Timestamp(123, 0),
      createdAt: new Timestamp(45, 0), updatedAt: new Timestamp(67, 0), galleryAlt: ['Image']
    };
    await service.updateProjectContent('draft-id', supplied);
    expect(service.updated).toEqual({ id: 'draft-id', data: { ...content, galleryAlt: ['Image'] } });
    await expectAsync(service.updateProjectContent('', supplied)).toBeRejectedWithError('Project ID is required.');
  });

  it('publishes a draft with a server timestamp within a transaction', async () => {
    await service.publishProject('draft-id');
    expect(service.transactionRuns).toBe(1);
    expect(service.transaction.get).toHaveBeenCalledTimes(1);
    const args: unknown[] = service.transaction.update.calls.mostRecent().args;
    expect(args[0]).toEqual(doc(firestore, 'projects', 'draft-id'));
    expect(args[1]).toEqual({ published: true, publishedAt: serverTimestamp() });
  });

  it('does not reset the timestamp when already published', async () => {
    service.document.data.and.returnValue({ ...content, published: true, publishedAt: 'existing' });
    await service.publishProject('published-id');
    expect(service.transaction.get).toHaveBeenCalledTimes(1);
    expect(service.transaction.update).not.toHaveBeenCalled();
  });

  it('unpublishes without changing the existing timestamp', async () => {
    service.document.data.and.returnValue({ ...content, published: true, publishedAt: new Timestamp(123, 0) });
    await service.unpublishProject('published-id');
    const args: unknown[] = service.transaction.update.calls.mostRecent().args;
    expect(args[0]).toEqual(doc(firestore, 'projects', 'published-id'));
    expect(args[1]).toEqual({ published: false });
  });

  it('does not update an already unpublished project on repeated calls', async () => {
    service.document.data.and.returnValue({ ...content, published: false, publishedAt: new Timestamp(123, 0) });
    await service.unpublishProject('draft-id');
    await service.unpublishProject('draft-id');
    expect(service.transaction.get).toHaveBeenCalledTimes(2);
    expect(service.transaction.update).not.toHaveBeenCalled();
  });

  it('sets the explicit unpublished flag when publication status is missing', async () => {
    service.document.data.and.returnValue({ ...content });
    await service.unpublishProject('legacy-id');
    const args: unknown[] = service.transaction.update.calls.mostRecent().args;
    expect(args[1]).toEqual({ published: false });
  });

  it('rejects both transitions when the document is missing', async () => {
    service.document.exists.and.returnValue(false);
    await expectAsync(service.publishProject('missing')).toBeRejectedWithError('Project not found: missing');
    await expectAsync(service.unpublishProject('missing')).toBeRejectedWithError('Project not found: missing');
    expect(service.transaction.update).not.toHaveBeenCalled();
  });

  it('rechecks publication state on a transaction retry after a concurrent publish', async () => {
    service.retryBeforeCommit = () => {
      service.document.data.and.returnValue({ ...content, published: true, publishedAt: 'other-timestamp' });
      service.transaction.update.calls.reset();
    };
    await service.publishProject('draft-id');
    expect(service.transaction.get).toHaveBeenCalledTimes(2);
    expect(service.transaction.update).not.toHaveBeenCalled();
  });

  it('fails if a project is deleted before a transaction retry', async () => {
    service.retryBeforeCommit = () => {
      service.document.exists.and.returnValue(false);
      service.transaction.update.calls.reset();
    };
    await expectAsync(service.publishProject('draft-id')).toBeRejectedWithError('Project not found: draft-id');
    expect(service.transaction.get).toHaveBeenCalledTimes(2);
    expect(service.transaction.update).not.toHaveBeenCalled();
  });

  it('checks slug uniqueness without filtering out draft projects', async () => {
    service.documents = [{ id: 'draft-id', data: () => ({ published: false }) }];
    await expectAsync(service.isSlugAvailable(' Shared_Slug ')).toBeResolvedTo(false);
    expect(queryEqual(service.lastQuery!, query(collection(firestore, 'projects'),
      where('slug', '==', 'shared-slug')))).toBeTrue();
    service.documents = [{ id: 'published-id', data: () => ({ published: true }) }];
    await expectAsync(service.isSlugAvailable('shared-slug')).toBeResolvedTo(false);
  });
});
