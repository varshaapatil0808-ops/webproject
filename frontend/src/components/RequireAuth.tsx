import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/api';
import { PageLoader } from './PageLoader';

export function RequireAuth({
  children,
  requireBusiness = true,
  allowedRoles,
}: {
  children: React.ReactNode;
  requireBusiness?: boolean;
  allowedRoles?: UserRole[];
}) {
  const { user, business, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageLoader label="Loading your shop workspace..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/403" replace />;
  }

  if (requireBusiness && !business) {
    if (user.role === 'SELLER') {
      return <Navigate to="/setup" replace />;
    }
    if (user.role === 'AREA_EXPERT') {
      return <Navigate to="/insights" replace />;
    }
    if (user.role === 'BROKER') {
      return <Navigate to="/leads" replace />;
    }
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}
