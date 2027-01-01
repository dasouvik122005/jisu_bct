import { Component, OnInit } from '@angular/core';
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
  hasQueryToken = false;
  password = '';
  confirmPassword = '';

  isSubmitting = false;
  errorMessage = '';
  successMessage = '';

  passwordStrength = 0;
  strengthLabel = '';
  strengthColor = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: Auth
  ) {}

  ngOnInit() {
    this.route.queryParamMap.subscribe((params) => {
      const urlToken = params.get('token') || '';
      if (urlToken) {
        this.token = urlToken;
        this.hasQueryToken = true;
      }
    });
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
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.token.trim()) {
      this.errorMessage = 'Reset token is missing or invalid.';
      return;
    }

    if (!this.password || this.password.length < 6) {
      this.errorMessage = 'Password must be at least 6 characters long.';
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Passwords do not match.';
      return;
    }

    this.isSubmitting = true;
    this.authService.resetPassword(this.token.trim(), this.password).subscribe({
      next: (res: any) => {
        this.isSubmitting = false;
        this.successMessage =
          res?.message || 'Password reset successful! Redirecting to login...';
        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 2000);
      },
      error: (err) => {
        this.isSubmitting = false;
        this.errorMessage =
          err.error?.message || 'Failed to reset password. Please try again.';
      },
    });
  }
}
