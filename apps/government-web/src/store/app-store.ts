import type { Locale } from '@wtp/shared-types';
import { create } from 'zustand';
import { changeLocale } from '../lib/i18n';

interface AppState {
  locale: Locale;
  activeRegionId: string | null;
  setLocale: (locale: Locale) => void;
  setActiveRegion: (id: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  locale: (typeof localStorage === 'undefined' ? null : (localStorage.getItem('wtp-locale') as Locale | null)) ?? 'fr',
  activeRegionId: null,
  setLocale: (locale) => {
    changeLocale(locale);
    set({ locale });
  },
  setActiveRegion: (activeRegionId) => set({ activeRegionId }),
}));
