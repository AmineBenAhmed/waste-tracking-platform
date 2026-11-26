import type { Locale } from '@wtp/shared-types';
import { create } from 'zustand';
import { changeLocale } from '../lib/i18n';

interface AppState {
  locale: Locale;
  activeOrganizationId: string | null;
  setLocale: (locale: Locale) => void;
  setActiveOrganization: (id: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  locale: (typeof localStorage === 'undefined' ? null : (localStorage.getItem('wtp-locale') as Locale | null)) ?? 'fr',
  activeOrganizationId: null,
  setLocale: (locale) => {
    changeLocale(locale);
    set({ locale });
  },
  setActiveOrganization: (activeOrganizationId) => set({ activeOrganizationId }),
}));
