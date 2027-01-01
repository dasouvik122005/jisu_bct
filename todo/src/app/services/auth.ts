import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export const SECURITY_QUESTIONS: string[] = [
  'What was the name of your first pet?',
  'What city were you born in?',
  "What is your mother's maiden name?",
  'What was the name of your elementary school?',
  'What is your favorite book or movie?',
];

@Injectable({
  providedIn: 'root',
})
export class Auth {
  isLoggedIn = signal(false);
  private apiUrl = `${environment.apiUrl}/auth`;

  constructor(private http: HttpClient) {
    this.checkToken();
  }

  checkToken() {
    if (typeof localStorage !== 'undefined') {
      const token = localStorage.getItem('token');
      this.isLoggedIn.set(!!token);
    }
  }

  login(token: string) {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('token', token);
    }
    this.isLoggedIn.set(true);
  }

  logout() {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('token');
    }
    this.isLoggedIn.set(false);
  }

  private getHeaders(): HttpHeaders {
    let headers = new HttpHeaders();
    if (typeof localStorage !== 'undefined') {
      const token = localStorage.getItem('token');
      if (token) {
        headers = headers.set('Authorization', `Bearer ${token}`);
      }
    }
    return headers;
  }

  getProfile(): Observable<any> {
    return this.http.get(`${this.apiUrl}/profile`, { headers: this.getHeaders() });
  }

  updateProfile(data: any): Observable<any> {
    return this.http.put(`${this.apiUrl}/profile`, data, { headers: this.getHeaders() });
  }

  deleteAccount(): Observable<any> {
    return this.http.delete(`${this.apiUrl}/profile`, { headers: this.getHeaders() });
  }

  forgotPassword(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/forgot-password`, { email });
  }

  getSecurityQuestion(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/forgot-password/question`, { email });
  }

  verifySecurityAnswer(email: string, securityAnswer: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/forgot-password/verify`, { email, securityAnswer });
  }

  resetPassword(token: string, password: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/reset-password`, { token, password });
  }
}
