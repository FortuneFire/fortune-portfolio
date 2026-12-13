import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { PortfolioComponent } from './portfolio.component';
import { PortfolioService } from '../../services/portfolio.service';

describe('PortfolioComponent', () => {
  let component: PortfolioComponent;
  let fixture: ComponentFixture<PortfolioComponent>;

  const portfolioServiceMock = {
    getProjects: jasmine.createSpy('getProjects').and.returnValue(of([]))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortfolioComponent],
      providers: [
        {
          provide: PortfolioService,
          useValue: portfolioServiceMock
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PortfolioComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
