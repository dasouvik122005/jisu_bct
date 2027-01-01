import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';

import { ForgotPassword } from './forgot-password';
import { environment } from '../../environments/environment';

describe('ForgotPassword', () => {
  let component: ForgotPassword;
  let fixture: ComponentFixture<ForgotPassword>;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ForgotPassword);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show error when submitting empty email', () => {
    component.email = '   ';
    component.fetchSecurityQuestion();
    expect(component.errorMessage()).toBe('Please enter your email address.');
  });

  it('should advance to step 2 after fetching security question', () => {
    component.email = 'test@example.com';
    component.fetchSecurityQuestion();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/forgot-password/question`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'test@example.com' });

    req.flush({ securityQuestion: 'What was the name of your first pet?' });

    expect(component.step()).toBe(2);
    expect(component.securityQuestion()).toBe('What was the name of your first pet?');
    expect(component.isSubmitting()).toBe(false);
  });

  it('should reset submitting state and show error on 400 response', () => {
    component.email = 'old@example.com';
    component.fetchSecurityQuestion();
    expect(component.isSubmitting()).toBe(true);

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/forgot-password/question`);
    req.flush(
      { message: 'No security question is set for this account.' },
      { status: 400, statusText: 'Bad Request' }
    );

    expect(component.isSubmitting()).toBe(false);
    expect(component.errorMessage()).toBe('No security question is set for this account.');
  });

  it('should verify security answer and navigate to reset-password with token', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.step.set(2);
    component.email = 'test@example.com';
    component.securityAnswer = 'Buddy';
    component.verifyAnswer();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/forgot-password/verify`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'test@example.com',
      securityAnswer: 'Buddy',
    });

    req.flush({ message: 'Identity verified!', resetToken: 'abc123token' });

    expect(navSpy).toHaveBeenCalledWith(['/reset-password'], {
      queryParams: { token: 'abc123token' },
    });
  });
});
