import { Component } from '@angular/core';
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
  step: 1 | 2 = 1;
  email = '';
  securityQuestion = '';
  securityAnswer = '';

  isSubmitting = false;
  errorMessage = '';
  successMessage = '';

  constructor(private authService: Auth, private router: Router) {}

  fetchSecurityQuestion() {
    const trimmedEmail = this.email.trim();
    if (!trimmedEmail) {
      this.errorMessage = 'Please enter your email address.';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.authService.getSecurityQuestion(trimmedEmail).subscribe({
      next: (res: any) => {
        this.isSubmitting = false;
        this.securityQuestion = res?.securityQuestion || '';
        this.securityAnswer = '';
        this.step = 2;
      },
      error: (err) => {
        this.isSubmitting = false;
        this.errorMessage =
          err.error?.message || 'Unable to find security question for this account.';
      },
    });
  }

  verifyAnswer() {
    const trimmedAnswer = this.securityAnswer.trim();
    if (!trimmedAnswer) {
      this.errorMessage = 'Please enter your security answer.';
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.authService
      .verifySecurityAnswer(this.email.trim(), trimmedAnswer)
      .subscribe({
        next: (res: any) => {
          this.isSubmitting = false;
          if (res?.resetToken) {
            this.router.navigate(['/reset-password'], {
              queryParams: { token: res.resetToken },
            });
          } else {
            this.errorMessage = 'Could not generate a password reset token.';
          }
        },
        error: (err) => {
          this.isSubmitting = false;
          this.errorMessage =
            err.error?.message || 'Incorrect security answer. Please try again.';
        },
      });
  }

  changeEmail() {
    this.step = 1;
    this.securityQuestion = '';
    this.securityAnswer = '';
    this.errorMessage = '';
    this.successMessage = '';
  }
}
