import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ForgotPassword } from './forgot-password';
import { environment } from '../../environments/environment';

describe('ForgotPassword', () => {
  let component: ForgotPassword;
  let fixture: ComponentFixture<ForgotPassword>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(ForgotPassword);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should reject an empty email without making a request', () => {
    component.email = '   ';
    component.requestReset();
    expect(component.errorMessage()).toBe('Please enter your email address.');
    httpMock.expectNone(`${environment.apiUrl}/auth/forgot-password`);
  });

  it('should request an email reset link and display only the generic response', () => {
    component.email = ' person@example.com ';
    component.requestReset();

    const request = httpMock.expectOne(`${environment.apiUrl}/auth/forgot-password`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: 'person@example.com' });
    request.flush({
      message: 'If an account with that email exists, a password reset link has been sent.',
      devMode: true,
      resetUrl: 'http://localhost:4200/reset-password#token=dev-token',
    });

    expect(component.successMessage()).toContain('If an account');
    expect(component.devResetUrl()).toContain('#token=dev-token');
    expect(component.isSubmitting()).toBe(false);
  });
});
