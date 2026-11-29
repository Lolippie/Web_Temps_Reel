import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { RoleSelector } from './role-selector';

@Component({
  standalone: true,
  template: '',
})
class TestPage {}

describe('RoleSelector', () => {
  let component: RoleSelector;
  let fixture: ComponentFixture<RoleSelector>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RoleSelector],
      providers: [
        provideRouter([
          { path: 'client-dashboard', component: TestPage },
          { path: 'waiter-dashboard', component: TestPage },
          { path: 'cook-dashboard', component: TestPage },
          { path: 'manager-dashboard', component: TestPage },
        ]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RoleSelector);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('navigates to the selected role dashboard', async () => {
    const router = TestBed.inject(Router);
    const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    const paths = [
      '/client-dashboard',
      '/waiter-dashboard',
      '/cook-dashboard',
      '/manager-dashboard',
    ];

    for (const [index, path] of paths.entries()) {
      buttons[index].click();
      await fixture.whenStable();
      expect(router.url).toBe(path);
    }
  });
});
