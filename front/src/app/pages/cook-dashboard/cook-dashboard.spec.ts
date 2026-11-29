import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CookDashboard } from './cook-dashboard';

describe('CookDashboard', () => {
  let component: CookDashboard;
  let fixture: ComponentFixture<CookDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CookDashboard],
    }).compileComponents();

    fixture = TestBed.createComponent(CookDashboard);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
