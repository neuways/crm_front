/**
 * Nueways CRM - Frontend Authentication Service
 * 
 * Interacts with backend authentication endpoints:
 * - POST /api/v1/auth/login (Authenticates employee credentials & issues 8-hour access token)
 */

import { api } from './api.js';
import { ApiResponse } from '../types/enquiry.types.js';
import { LoginCredentials, LoginResponseData, UserProfile } from '../types/auth.types.js';

export class AuthService {
  /**
   * Submits employee credentials to backend login endpoint.
   * On success: Returns signed JWT access token, sets HttpOnly persistent cookie, and returns user profile.
   * On failure: Returns standardized 400 (validation) or 401 (invalid/deactivated) error envelope.
   */
  async login(credentials: LoginCredentials): Promise<ApiResponse<LoginResponseData>> {
    return api.post<LoginResponseData, LoginCredentials>('/auth/login', credentials);
  }

  /**
   * Submits verified Google ID token to backend for employee authentication.
   * Enforces that the CRM account already exists in MongoDB and reads trusted role from database.
   */
  async loginWithGoogle(idToken: string): Promise<ApiResponse<LoginResponseData>> {
    return api.post<LoginResponseData, { idToken: string }>('/auth/google', { idToken });
  }

  /**
   * Retrieves and restores the currently authenticated employee session (/auth/me).
   * Verified by the backend via persistent HttpOnly session cookie or Bearer token.
   */
  async getMe(): Promise<ApiResponse<{ user: UserProfile }>> {
    return api.get<{ user: UserProfile }>('/auth/me');
  }

  /**
   * Exchanges the HttpOnly refresh token cookie for a fresh short-lived access token and rotated cookie.
   */
  async refresh(): Promise<ApiResponse<LoginResponseData>> {
    const outcome = await api.refreshSessionSingleFlight(api.getToken());
    if (outcome.status === 'refreshed') {
      return {
        success: true,
        statusCode: 200,
        data: outcome.token && outcome.user ? { token: outcome.token, user: outcome.user } : undefined
      };
    }
    if (outcome.status === 'unauthorized') {
      return {
        success: false,
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Session has expired or been revoked.'
      };
    }
    return {
      success: false,
      statusCode: outcome.statusCode,
      error: outcome.error,
      message: outcome.message
    };
  }

  /**
   * Concludes the user session and instructs the backend to clear the HttpOnly cookie.
   */
  async logout(devicePayload?: {
    deviceToken?: string;
    deviceId?: string;
  }): Promise<ApiResponse<void>> {
    return api.post<void, { deviceToken?: string; deviceId?: string }>(
      '/auth/logout',
      devicePayload || {}
    );
  }

  /**
   * Updates employee password (e.g. upon first-time login or routine update).
   */
  async changePassword(oldPassword: string, newPassword: string): Promise<ApiResponse<void>> {
    return api.post<void, { oldPassword: string; newPassword: string }>('/auth/change-password', {
      oldPassword,
      newPassword
    });
  }

  /**
   * Skips mandatory password setup for the current login session while keeping
   * the employee's temporary password valid for future sign-in or password change.
   */
  async skipPasswordChange(): Promise<ApiResponse<LoginResponseData>> {
    const res = await api.post<LoginResponseData, Record<string, never>>('/auth/skip-password-change', {});
    if (res.success && res.data?.token) {
      api.setToken(res.data.token);
    }
    return res;
  }
}

export const authService = new AuthService();
