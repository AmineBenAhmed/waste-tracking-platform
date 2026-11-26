import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { loginSchema } from '@wtp/shared-validation';
import { Button, Card, ErrorState } from '@wtp/ui';
import { fetchMe, login } from '../lib/api';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => login(email, password),
    onSuccess: async () => {
      await queryClient.fetchQuery({ queryKey: ['me'], queryFn: fetchMe });
      navigate('/', { replace: true });
    },
  });

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setValidationError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setValidationError(t('invalidCredentials'));
      return;
    }
    mutation.mutate();
  }

  const message = validationError ?? (mutation.isError ? t('invalidCredentials') : null);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <Card title={t('signIn')} className="w-full max-w-md">
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">{t('email')}</span>
            <input
              aria-label={t('email')}
              autoComplete="email"
              className="w-full rounded-md border border-slate-300 px-3 py-2"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">{t('password')}</span>
            <input
              aria-label={t('password')}
              autoComplete="current-password"
              className="w-full rounded-md border border-slate-300 px-3 py-2"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {message ? <ErrorState message={message} /> : null}
          <Button className="w-full" disabled={mutation.isPending} type="submit">
            {mutation.isPending ? t('signingIn') : t('signIn')}
          </Button>
        </form>
      </Card>
    </main>
  );
}
