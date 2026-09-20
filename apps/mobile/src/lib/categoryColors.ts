import type { ServiceCategoryId } from '@revo-fix/shared';

/** One vivid accent per service category, shared by the customer home screen's
 * category grid and the worker job feed's category chips — keeps both sides
 * reading as the same visual language instead of a flat brand-color wash. */
export const SERVICE_CATEGORY_COLORS: Record<ServiceCategoryId, { bg: string; fg: string }> = {
  aircon: { bg: 'bg-sky-100', fg: '#0284c7' },
  plumbing: { bg: 'bg-blue-100', fg: '#2563eb' },
  electrical: { bg: 'bg-amber-100', fg: '#d97706' },
  appliance_repair: { bg: 'bg-orange-100', fg: '#ea580c' },
  water_pump: { bg: 'bg-cyan-100', fg: '#0891b2' },
  carpentry: { bg: 'bg-yellow-100', fg: '#ca8a04' },
  painting: { bg: 'bg-fuchsia-100', fg: '#c026d3' },
  cctv_smart_home: { bg: 'bg-indigo-100', fg: '#4f46e5' },
  solar: { bg: 'bg-red-100', fg: '#dc2626' },
};
