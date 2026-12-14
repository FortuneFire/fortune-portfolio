import { TestBed } from '@angular/core/testing';
import { Injectable } from '@angular/core';
import { Firestore } from '@angular/fire/firestore';
import { Storage } from '@angular/fire/storage';

import { PortfolioService } from './portfolio.service';

@Injectable()
class TestPortfolioService extends PortfolioService {
  projectIds: string[] = [];
  queriedSlugs: string[] = [];
  queryError: Error | null = null;

  protected override async findProjectIdsBySlug(slug: string): Promise<string[]> {
    this.queriedSlugs.push(slug);

    if (this.queryError) {
      throw this.queryError;
    }

    return this.projectIds;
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
});
