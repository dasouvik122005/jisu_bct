import { Component, ChangeDetectorRef } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Auth } from '../services/auth';

@Component({
  selector: 'app-login',
  imports: [RouterLink, FormsModule, CommonModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  credentials = {
    email: '',
    password: ''
  };

  errorMessage = '';

  constructor(
    private router: Router,
    private authService: Auth,
    private cdr: ChangeDetectorRef
  ) {}

  login() {
    this.errorMessage = '';
    
    this.authService.authenticate(this.credentials)
      .subscribe({
        next: (res) => {
          this.authService.login(res.token);
          this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          this.errorMessage = err.error?.message || 'Login failed';
          this.cdr.markForCheck();
        }
      });
  }
}
