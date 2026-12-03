
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface AuthUser {
  id?: number;
  userId?: number;
  email: string;
  fullName: string;
  role?: string;
  phone?: string;
  avatarUrl?: string;
}

export function isAdminRole(role?: string | null): boolean {
  if (!role) return false;

  const normalized = role.trim().toUpperCase();

  return normalized === 'ROLE_ADMIN' || normalized === 'ADMIN';
}

interface AuthState {
  isAuthenticated: boolean;
  user: AuthUser | null;
  token: string | null;
}

const initialState: AuthState = {
  isAuthenticated: false,
  user: null,
  token: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    // ==========================================
    // LOGIN
    // ==========================================
    setCredentials: (
      state,
      action: PayloadAction<{
        user: AuthUser;
        token: string;
      }>
    ) => {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.isAuthenticated = true;

      if (typeof window !== 'undefined') {
        localStorage.setItem('token', action.payload.token);
        localStorage.setItem(
          'user',
          JSON.stringify(action.payload.user)
        );
        localStorage.removeItem('seeme_wishlist_items');
        window.dispatchEvent(new Event('wishlist_updated'));
      }
    },

    // ==========================================
    // UPDATE USER INFORMATION
    // ==========================================
    updateUser: (
      state,
      action: PayloadAction<Partial<AuthUser>>
    ) => {
      if (state.user) {
        state.user = {
          ...state.user,
          ...action.payload,
        };

        if (typeof window !== 'undefined') {
          localStorage.setItem(
            'user',
            JSON.stringify(state.user)
          );
        }
      }
    },

    // ==========================================
    // LOGOUT
    // ==========================================
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;

      if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('seeme_wishlist_items');
        window.dispatchEvent(new Event('wishlist_updated'));
      }
    },
  },
});

export const {
  setCredentials,
  updateUser,
  logout,
} = authSlice.actions;

export default authSlice.reducer;
