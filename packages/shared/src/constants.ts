export const SERVICE_CATEGORIES = [
  { id: 'aircon', label: 'Aircon', icon: 'snow-outline' },
  { id: 'plumbing', label: 'Plumbing', icon: 'water-outline' },
  { id: 'electrical', label: 'Electrical', icon: 'flash-outline' },
  { id: 'appliance_repair', label: 'Appliance Repair', icon: 'construct-outline' },
  { id: 'water_pump', label: 'Water Pump/Tank', icon: 'repeat-outline' },
  { id: 'carpentry', label: 'Carpentry', icon: 'hammer-outline' },
  { id: 'painting', label: 'Painting', icon: 'color-palette-outline' },
  { id: 'cctv_smart_home', label: 'CCTV & Smart Home', icon: 'videocam-outline' },
  { id: 'solar', label: 'Solar', icon: 'sunny-outline' },
] as const;

export type ServiceCategoryId = (typeof SERVICE_CATEGORIES)[number]['id'];

/** Mirrors public.mandalay_township in supabase/schema.sql. Mandalay city + immediate satellite townships. */
export const MANDALAY_TOWNSHIPS = [
  { id: 'aungmyethazan', label: 'Aungmyethazan' },
  { id: 'chanayethazan', label: 'Chanayethazan' },
  { id: 'maha_aungmye', label: 'Maha Aungmye' },
  { id: 'chan_mya_tharsi', label: 'Chanmyatharsi' },
  { id: 'pyigyidagon', label: 'Pyigyidagon' },
  { id: 'amarapura', label: 'Amarapura' },
  { id: 'patheingyi', label: 'Patheingyi' },
] as const;

// Display labels for job status, payment status, payment method, and service
// category all live in the i18n dictionaries now (t('jobStatus.requested'),
// etc.) instead of here, so there's one source of truth per language instead
// of English-only constants that would drift from the translations.

/**
 * Mirrors public.platform_commission_rate() in supabase/schema.sql — the
 * server always recomputes the real split, this is only for showing an
 * estimate in the UI before settlement. Keep the two in sync by hand.
 */
export const PLATFORM_COMMISSION_RATE = 0.2;

export const SUPPORT_CONTACT = {
  phone: '+959750660438',
  email: 'naythunaing01@gmail.com',
};
