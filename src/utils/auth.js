import Cookies from "js-cookie";

export const getUserToken = () =>
  Cookies.get("userToken") ||
  localStorage.getItem("userToken") ||
  localStorage.getItem("HOOGI_user_token") ||
  "";

export const getUserAuthHeaders = (headers = {}) => {
  const token = getUserToken();
  return token ? { ...headers, Authorization: `Bearer ${token}` } : headers;
};

export const clearUserAuth = () => {
  Cookies.remove("userToken", { path: "/" });
  Cookies.remove("HOOGI_user", { path: "/" });
  localStorage.removeItem("userToken");
  localStorage.removeItem("HOOGI_user_token");
  localStorage.removeItem("HOOGI_user");
};
