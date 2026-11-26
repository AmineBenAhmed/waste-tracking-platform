import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { LoadingState } from '@wtp/ui';
import { fetchMe } from '../lib/api';

export function AuthGate({ children }: { children: ReactNode }) {
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, retry: false });

  if (me.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingState />
      </div>
    );
  }
  if (me.isError) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
