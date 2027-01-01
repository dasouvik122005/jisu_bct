import { Component, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Auth } from '../services/auth';

@Component({
  selector: 'app-reset-password',
  imports: [RouterLink, FormsModule, CommonModule],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
})
export class ResetPassword implements OnInit {
  token = '';
  hasResetToken = signal(false);
  password = '';
  confirmPassword = '';

  isSubmitting = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  passwordStrength = 0;
  strengthLabel = '';
  strengthColor = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: Auth
  ) {}

  ngOnInit() {
    const urlToken =
      this.route.snapshot.queryParamMap.get('token') ||
      new URLSearchParams(this.route.snapshot.fragment || '').get('token') ||
      '';
    if (urlToken) {
      this.token = urlToken;
      this.hasResetToken.set(true);
      this.removeResetTokenFromUrl();
    }
  }

  private removeResetTokenFromUrl() {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('token');
    url.hash = '';
    window.history.replaceState({}, document.title, `${url.pathname}${url.search}`);
  }

  checkPasswordStrength() {
    const p = this.password;
    if (!p) {
      this.passwordStrength = 0;
      this.strengthLabel = '';
      this.strengthColor = '';
      return;
    }

    let score = 0;
    if (p.length > 5) score += 20;
    if (p.length > 7) score += 20;
    if (/[A-Z]/.test(p)) score += 20;
    if (/[0-9]/.test(p)) score += 20;
    if (/[^A-Za-z0-9]/.test(p)) score += 20;

    this.passwordStrength = score;

    if (score < 40) {
      this.strengthLabel = 'Weak';
      this.strengthColor = 'var(--danger-color, #ff4757)';
    } else if (score < 80) {
      this.strengthLabel = 'Medium';
      this.strengthColor = 'var(--warning-color, #ffa502)';
    } else {
      this.strengthLabel = 'Strong';
      this.strengthColor = 'var(--success-color, #2ed573)';
    }
  }

  submitReset() {
    this.errorMessage.set('');
    this.successMessage.set('');

    if (!this.token.trim()) {
      this.errorMessage.set('Reset token is missing or invalid.');
      return;
    }

    if (!this.password || this.password.length < 8) {
      this.errorMessage.set('Password must be at least 8 characters long.');
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.errorMessage.set('Passwords do not match.');
      return;
    }

    this.isSubmitting.set(true);
    this.authService.resetPassword(this.token.trim(), this.password).subscribe({
      next: (res: any) => {
        this.isSubmitting.set(false);
        this.successMessage.set(
          res?.message || 'Password reset successful! Redirecting to login...'
        );
        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 2000);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err.error?.message || 'Failed to reset password. Please try again.'
        );
      },
    });
  }
}
