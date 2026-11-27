import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, PageHeader } from '@wtp/ui';
import { AuthGate } from './auth/AuthGate';
import { AppShell } from './components/AppShell';
import { CatalogPage } from './pages/CatalogPage';
import { Dashboard } from './pages/Dashboard';
import { FindingsPage } from './pages/FindingsPage';
import { InspectionsPage } from './pages/InspectionsPage';
import { LoginPage } from './pages/LoginPage';
import { ManifestPage } from './pages/ManifestPage';
import { OperationsPage } from './pages/OperationsPage';
import { ReportsPage } from './pages/ReportsPage';
import { TreatmentPage } from './pages/TreatmentPage';

const queryClient = new QueryClient();

function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} description="Planned for an upcoming implementation phase" />
      <Card>
        <p className="text-sm text-slate-600">This section is not implemented yet. Backend authorization remains mandatory when it is.</p>
      </Card>
    </>
  );
}

export default function App() {
  const { t } = useTranslation();
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename="/government">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <AuthGate>
                <AppShell>
                  <Outlet />
                </AppShell>
              </AuthGate>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route path="/organizations" element={<Placeholder title={t('organizations')} />} />
            <Route path="/establishments" element={<Placeholder title={t('establishments')} />} />
            <Route path="/users" element={<Placeholder title={t('users')} />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/manifests" element={<ManifestPage />} />
            <Route path="/collections" element={<OperationsPage section="collections" />} />
            <Route path="/transport" element={<OperationsPage section="transport" />} />
            <Route path="/facilities" element={<TreatmentPage mode="oversight" view="facilities" />} />
            <Route path="/treatments" element={<TreatmentPage mode="oversight" view="treatments" />} />
            <Route path="/inspections" element={<InspectionsPage />} />
            <Route path="/findings" element={<FindingsPage />} />
            <Route path="/authorizations" element={<Placeholder title={t('authorizations')} />} />
            <Route path="/documents" element={<Placeholder title={t('documents')} />} />
            <Route path="/notifications" element={<Placeholder title={t('notifications')} />} />
            <Route path="/audit" element={<Placeholder title={t('audit')} />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/regulatory" element={<Placeholder title={t('regulatory')} />} />
            <Route path="/settings" element={<Placeholder title={t('settings')} />} />
            <Route path="*" element={<Placeholder title="Not found" />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
