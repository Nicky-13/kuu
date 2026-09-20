import type { JobStatus } from '@revo-fix/shared';

/** Pill colours per job status, shared by the customer home's active-booking card and the worker's Active Work cards. */
export const JOB_STATUS_PILL: Record<JobStatus, { bg: string; fg: string }> = {
  requested: { bg: '#fef3c7', fg: '#b45309' },
  assigned: { bg: '#dbeafe', fg: '#1d4ed8' },
  on_the_way: { bg: '#e0e7ff', fg: '#4338ca' },
  arrived: { bg: '#ede9fe', fg: '#6d28d9' },
  in_progress: { bg: '#d1fae5', fg: '#047857' },
  completed: { bg: '#f3f4f6', fg: '#4b5563' },
  cancelled: { bg: '#fee2e2', fg: '#b91c1c' },
};
