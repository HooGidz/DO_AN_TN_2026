import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { authFetch, clearAdminToken, getAdminToken } from './apiFetch';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function RequireAdmin({ children }) {
  const location = useLocation();
  const [authorized, setAuthorized] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(async () => {
        if (!getAdminToken()) return false;
        const response = await authFetch(`${API_URL}/api/auth/me`);
        if (!response.ok) {
          clearAdminToken();
          return false;
        }
        const result = await response.json().catch(() => null);
        return String(result?.user?.role || '').toLowerCase() === 'admin';
      })
      .catch(() => {
        clearAdminToken();
        return false;
      })
      .then((isAuthorized) => { if (active) setAuthorized(isAuthorized); });
    return () => { active = false; };
  }, []);

  if (authorized === null) return <div className="p-4 text-center">Đang xác minh quyền truy cập...</div>;
  if (!authorized) return <Navigate to="/admin/login" replace state={{ from: location }} />;
  return children;
}
