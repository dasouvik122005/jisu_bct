import { Routes } from '@angular/router';
import { authGuard } from './services/auth.guard';

export const routes: Routes = [
    { path: '', loadComponent: () => import('./home/home').then((module) => module.Home) },
    { path: 'home', loadComponent: () => import('./home/home').then((module) => module.Home) },
    { path: 'about', loadComponent: () => import('./about/about').then((module) => module.About) },
    { path: 'register', loadComponent: () => import('./register/register').then((module) => module.Register) },
    { path: 'login', loadComponent: () => import('./login/login').then((module) => module.Login) },
    { path: 'forgot-password', loadComponent: () => import('./forgot-password/forgot-password').then((module) => module.ForgotPassword) },
    { path: 'reset-password', loadComponent: () => import('./reset-password/reset-password').then((module) => module.ResetPassword) },
    { path: 'dashboard', loadComponent: () => import('./dashboard/dashboard').then((module) => module.Dashboard), canActivate: [authGuard] },
    { path: 'settings', loadComponent: () => import('./settings/settings').then((module) => module.Settings), canActivate: [authGuard] },
    { path: '**', redirectTo: 'home' },
];
