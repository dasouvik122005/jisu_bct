import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ResetPassword } from './reset-password';
import { environment } from '../../environments/environment';

describe('ResetPassword', () => {
  let component: ResetPassword;
  let fixture: ComponentFixture<ResetPassword>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResetPassword],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({}),
              fragment: 'token=url-reset-token',
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ResetPassword);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create and read token from URL fragment', () => {
    expect(component).toBeTruthy();
    expect(component.token).toBe('url-reset-token');
    expect(component.hasResetToken()).toBe(true);
  });

  it('should reject mismatched passwords', () => {
    component.password = 'secret123';
    component.confirmPassword = 'different';
    component.submitReset();
    expect(component.errorMessage()).toBe('Passwords do not match.');
  });

  it('should submit reset password request', () => {
    component.password = 'newPass123!';
    component.confirmPassword = 'newPass123!';
    component.submitReset();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/reset-password`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      token: 'url-reset-token',
      password: 'newPass123!',
    });

    req.flush({ message: 'Password reset successful.' });
    expect(component.successMessage()).toBe('Password reset successful.');
    expect(component.isSubmitting()).toBe(false);
  });
});
