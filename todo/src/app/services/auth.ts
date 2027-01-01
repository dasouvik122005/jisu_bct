import { Injectable, Signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthTokenStore } from './auth-token.store';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
  message: string;
}

export interface ProfileUpdate {
  name: string;
  email: string;
}

@Injectable({
  providedIn: 'root',
})
export class Auth {
  readonly isLoggedIn: Signal<boolean>;
  private apiUrl = `${environment.apiUrl}/auth`;

  constructor(private http: HttpClient, private tokenStore: AuthTokenStore) {
    this.isLoggedIn = tokenStore.isLoggedIn;
  }

  checkToken() {
    this.tokenStore.getToken();
  }

  login(token: string) {
    this.tokenStore.set(token);
  }

  logout() {
    this.tokenStore.clear();
  }

  register(data: Pick<AuthUser, 'name' | 'email'> & { password: string }): Observable<{ message: string; user: AuthUser }> {
    return this.http.post<{ message: string; user: AuthUser }>(`${this.apiUrl}/register`, data);
  }

  authenticate(credentials: Pick<AuthUser, 'email'> & { password: string }): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, credentials);
  }

  getProfile(): Observable<any> {
    return this.http.get(`${this.apiUrl}/profile`);
  }

  updateProfile(data: ProfileUpdate): Observable<any> {
    return this.http.put(`${this.apiUrl}/profile`, data);
  }

  deleteAccount(): Observable<any> {
    return this.http.delete(`${this.apiUrl}/profile`);
  }

  forgotPassword(email: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/forgot-password`, { email });
  }

  resetPassword(token: string, password: string): Observable<any> {
    return this.http.post(`${this.apiUrl}/reset-password`, { token, password });
  }
}
