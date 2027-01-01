import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  email = '';
  isSubmitting = signal(false);
  errorMessage = signal('');
  successMessage = signal('');
  devResetUrl = signal('');

  constructor(private authService: Auth) {}

  requestReset() {
    const email = this.email.trim();
    if (!email) {
      this.errorMessage.set('Please enter your email address.');
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.devResetUrl.set('');

    this.authService.forgotPassword(email).subscribe({
      next: (response: any) => {
        this.isSubmitting.set(false);
        this.successMessage.set(
          response?.message || 'If an account exists, a reset link has been sent.'
        );
        if (response?.devMode && response?.resetUrl) {
          this.devResetUrl.set(response.resetUrl);
        }
      },
      error: (error) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          error.error?.message || 'Unable to request a password reset right now.'
        );
      },
    });
  }
}
