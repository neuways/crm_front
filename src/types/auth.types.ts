/**
 * Authentication and User Types matching backend source conventions
 * (server/src/types/auth.types.ts and models/user.model.ts)
 */

export type UserRole = "ADMIN" | "MANAGER" | "TEAM_LEADER" | "SALES" | "MARKETING_MANAGER";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  isActive?: boolean;
  mustChangePassword?: boolean;
  avatarUrl?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponseData {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    role: UserRole;
    mustChangePassword?: boolean;
  };
}

export interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  isInitializing?: boolean;
  isLoading: boolean;
  sessionError?: string | null;
  retryAfterSeconds?: number;
  loginRetryAfterSeconds?: number;
  retrySessionVerification?: () => Promise<void>;
  login: (
    credentials: LoginCredentials,
  ) => Promise<{ success: boolean; error?: string; retryAfterSeconds?: number }>;
  logout: () => void;
  clearMustChangePassword: (newToken?: string, updatedUser?: UserProfile) => void;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
}
