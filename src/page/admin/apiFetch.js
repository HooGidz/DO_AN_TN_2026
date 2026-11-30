const TOKEN_KEY = "HOOGI-admin-token";

export const getAdminToken = () => {
  try {
    return (
      localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ""
    );
  } catch {
    return "";
  }
};

export const saveAdminToken = (token, remember) => {
  clearAdminToken();
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(TOKEN_KEY, token);
};

export const clearAdminToken = () => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    return;
  }
};

export const authFetch = (input, init = {}) => {
  const headers = new Headers(init.headers || {});
  const token = getAdminToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
};
