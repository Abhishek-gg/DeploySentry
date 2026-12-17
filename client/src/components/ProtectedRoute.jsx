import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute() {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) {
    return <div className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">Restoring your session…</div>;
  }
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />;
}
