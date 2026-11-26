import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMe, login } from '../lib/api';
import { LoginPage } from './LoginPage';
import '../lib/i18n';

vi.mock('../lib/api', () => ({
  login: vi.fn().mockResolvedValue({ accessToken: 'token', tokenType: 'Bearer', refreshExpiresAt: '2026-01-01T00:00:00.000Z' }),
  fetchMe: vi.fn().mockResolvedValue({
    user: { id: '1', email: 'admin@demo.waste.tn', firstName: 'Admin', lastName: 'User', locale: 'fr' },
    memberships: [],
    governmentRoles: [],
    activeOrganizationId: null,
    permissions: [],
    nationalAccess: false,
  }),
}));

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof localStorage !== 'undefined') localStorage.clear();
  });

  it('submits valid credentials through the shared API client', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <LoginPage />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Adresse e-mail/i), { target: { value: 'admin@demo.waste.tn' } });
    fireEvent.change(screen.getByLabelText(/Mot de passe/i), { target: { value: 'DemoPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Se connecter/i }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith('admin@demo.waste.tn', 'DemoPass123!');
      expect(fetchMe).toHaveBeenCalled();
    });
  });
});
