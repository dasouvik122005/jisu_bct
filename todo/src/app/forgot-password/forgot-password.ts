import { Component, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Auth } from '../services/auth';

@Component({
  selector: 'app-forgot-password',
  imports: [RouterLink, FormsModule, CommonModule],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
})
export class ForgotPassword {
  step = signal<1 | 2>(1);
  email = '';
  securityQuestion = signal('');
  securityAnswer = '';

  isSubmitting = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  constructor(private authService: Auth, private router: Router) {}

  fetchSecurityQuestion() {
    const trimmedEmail = this.email.trim();
    if (!trimmedEmail) {
      this.errorMessage.set('Please enter your email address.');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.authService.getSecurityQuestion(trimmedEmail).subscribe({
      next: (res: any) => {
        this.isSubmitting.set(false);
        this.securityQuestion.set(res?.securityQuestion || '');
        this.securityAnswer = '';
        this.step.set(2);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err.error?.message || 'Unable to find security question for this account.'
        );
      },
    });
  }

  verifyAnswer() {
    const trimmedAnswer = this.securityAnswer.trim();
    if (!trimmedAnswer) {
      this.errorMessage.set('Please enter your security answer.');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    this.authService
      .verifySecurityAnswer(this.email.trim(), trimmedAnswer)
      .subscribe({
        next: (res: any) => {
          this.isSubmitting.set(false);
          if (res?.resetToken) {
            this.router.navigate(['/reset-password'], {
              queryParams: { token: res.resetToken },
            });
          } else {
            this.errorMessage.set('Could not generate a password reset token.');
          }
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(
            err.error?.message || 'Incorrect security answer. Please try again.'
          );
        },
      });
  }

  changeEmail() {
    this.step.set(1);
    this.securityQuestion.set('');
    this.securityAnswer = '';
    this.errorMessage.set('');
    this.successMessage.set('');
  }
}
