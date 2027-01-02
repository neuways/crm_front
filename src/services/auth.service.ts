/**
 * Nueways CRM - Frontend Authentication Service
 *
 * Handles employee authentication, session restoration,
 * access token refresh and password management.
 */

import { api } from "./api.js";
import { ApiResponse } from "../types/enquiry.types.js";
import {
  LoginCredentials,
  LoginResponseData,
  UserProfile,
} from "../types/auth.types.js";

export class AuthService {
  /**
   * Authenticates employee credentials and establishes
   * an HttpOnly cookie-based session.
   */
  async login(
    credentials: LoginCredentials,
  ): Promise<ApiResponse<LoginResponseData>> {
    return api.post<LoginResponseData, LoginCredentials>(
      "/auth/login",
      credentials,
    );
  }

  /**
   * Single-round-trip session restoration (POST /auth/session).
   * Returns statusCode 404 when the backend predates /auth/session so callers can fall back to getMe -> refresh.
   */
  async bootstrapSession(): Promise<
    ApiResponse<LoginResponseData & { renewed?: boolean }>
  > {
    const outcome = await api.bootstrapSessionSingleFlight();

    if (outcome.status === "authenticated") {
      return {
        success: true,
        statusCode: 200,
        data: {
          token: outcome.token,
          user: outcome.user,
          renewed: outcome.renewed,
        },
      };
    }

    if (outcome.status === "unsupported") {
      return {
        success: false,
        statusCode: 404,
        error: "SessionBootstrapUnsupported",
        message: "Single-step session bootstrap endpoint unavailable.",
      };
    }

    if (outcome.status === "unauthorized") {
      return {
        success: false,
        statusCode: 401,
        error: outcome.errorCode || "Unauthorized",
        message: "Session has expired or been revoked.",
      };
    }

    return {
      success: false,
      statusCode: outcome.statusCode,
      error: outcome.error,
      message: outcome.message,
      ...(outcome.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: outcome.retryAfterSeconds }
        : {}),
    };
  }

  /**
   * Retrieves the server-verified employee profile.
   */
  async getMe(): Promise<ApiResponse<{ user: UserProfile }>> {
    return api.get<{ user: UserProfile }>("/auth/me");
  }

  /**
   * Exchanges the HttpOnly refresh token cookie for
   * a fresh access token and restores the user profile.
   */
  async refresh(): Promise<ApiResponse<LoginResponseData>> {
    const outcome = await api.refreshSessionSingleFlight(api.getToken());

    if (outcome.status === "refreshed") {
      const token = outcome.token;

      // A successful refresh must provide an access token.
      if (!token) {
        return {
          success: false,
          statusCode: 503,
          error: "Session Recovery Incomplete",
          message: "Unable to restore the access token. Please retry.",
        };
      }

      // Keep the API client synchronized with the refreshed token.
      api.setToken(token);

      // Normal refresh response includes the user profile.
      if (outcome.user) {
        return {
          success: true,
          statusCode: 200,
          data: {
            token,
            user: outcome.user,
          },
        };
      }

      // Cross-tab refresh may return a token without a user.
      // Retrieve the verified profile from the backend.
      const profileResponse = await this.getMe();

      if (profileResponse.success && profileResponse.data?.user) {
        return {
          success: true,
          statusCode: 200,
          data: {
            token,
            user: profileResponse.data.user,
          },
        };
      }

      // Preserve HTTP 429 and Retry-After instead of masking it as 503.
      if (profileResponse.statusCode === 429) {
        return {
          success: false,
          statusCode: 429,
          error: profileResponse.error || "TooManyRequests",
          message:
            profileResponse.message ||
            "Too many requests. Please wait before trying again.",
          ...(profileResponse.retryAfterSeconds !== undefined
            ? { retryAfterSeconds: profileResponse.retryAfterSeconds }
            : {}),
        };
      }

      if (profileResponse.statusCode === 401) {
        // The refresh itself just succeeded moments ago; do not falsely terminate
        // the session on a transient cross-tab profile mismatch. Let the caller
        // retry verification so a truly deactivated/revoked session is caught on /refresh.
        return {
          success: false,
          statusCode: 503,
          error: "SessionVerificationIncomplete",
          message:
            profileResponse.message ||
            "Unable to verify the refreshed session. Please retry.",
        };
      }

      // Profile verification failed transiently. Treat recovery as incomplete
      // rather than declaring the refresh session revoked.
      return {
        success: false,
        statusCode: 503,
        error: "Session Verification Incomplete",
        message:
          profileResponse.message ||
          "Unable to verify the refreshed session. Please retry.",
      };
    }

    // The refresh endpoint rejected the session.
    if (outcome.status === "unauthorized") {
      return {
        success: false,
        statusCode: 401,
        error: outcome.errorCode || "Unauthorized",
        message: "Session has expired or been revoked.",
      };
    }

    // Preserve temporary network and server errors.
    return {
      success: false,
      statusCode: outcome.statusCode,
      error: outcome.error,
      message: outcome.message,
      ...(outcome.retryAfterSeconds ? { retryAfterSeconds: outcome.retryAfterSeconds } : {}),
    };
  }

  /**
   * Concludes the user session and instructs the backend
   * to clear authentication cookies.
   */
  async logout(devicePayload?: {
    deviceToken?: string;
    deviceId?: string;
  }): Promise<ApiResponse<void>> {
    return api.post<void, { deviceToken?: string; deviceId?: string }>(
      "/auth/logout",
      devicePayload || {},
    );
  }

  /**
   * Updates the employee password and receives a newly issued session when permitted.
   */
  async changePassword(
    oldPassword: string,
    newPassword: string,
  ): Promise<
    ApiResponse<{
      token?: string;
      expiresIn?: string;
      user?: UserProfile;
      sessionReissued?: boolean;
      requiresReauthentication?: boolean;
    }>
  > {
    return api.post<
      {
        token?: string;
        expiresIn?: string;
        user?: UserProfile;
        sessionReissued?: boolean;
        requiresReauthentication?: boolean;
      },
      { oldPassword: string; newPassword: string }
    >("/auth/change-password", {
      oldPassword,
      newPassword,
    });
  }

  /**
   * Skips mandatory password setup for the current session.
   */
  async skipPasswordChange(): Promise<ApiResponse<LoginResponseData>> {
    const res = await api.post<LoginResponseData, Record<string, never>>(
      "/auth/skip-password-change",
      {},
    );

    if (res.success && res.data?.token) {
      api.setToken(res.data.token);
    }

    return res;
  }
}

export const authService = new AuthService();
