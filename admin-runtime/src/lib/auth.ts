const TOKEN_KEY_PREFIX = "dbcreate.admin.token.";
const USER_KEY_PREFIX = "dbcreate.admin.user.";

export type AdminAuthState = {
  token: string;
  email: string;
};

export const getAuthState = (slug: string): AdminAuthState | null => {
  try {
    const token = localStorage.getItem(TOKEN_KEY_PREFIX + slug);
    const userJson = localStorage.getItem(USER_KEY_PREFIX + slug);
    if (!token || !userJson) return null;
    const user = JSON.parse(userJson) as { email: string };
    return { token, email: user.email };
  } catch {
    return null;
  }
};

export const setAuthState = (slug: string, state: AdminAuthState): void => {
  localStorage.setItem(TOKEN_KEY_PREFIX + slug, state.token);
  localStorage.setItem(USER_KEY_PREFIX + slug, JSON.stringify({ email: state.email }));
};

export const clearAuthState = (slug: string): void => {
  localStorage.removeItem(TOKEN_KEY_PREFIX + slug);
  localStorage.removeItem(USER_KEY_PREFIX + slug);
};
