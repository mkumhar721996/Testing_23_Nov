import type { IconName } from '../components/Icon';

export type Shortcut = { id: string; label: string; icon: IconName; to: string };

// Destinations are owned by other epics; this is the one place that names them.
export const RECENT_APPS: readonly Shortcut[] = [
  { id: 'leave', label: 'Leave', icon: 'cal', to: '/leave' },
  { id: 'compensation', label: 'Compensation', icon: 'sliders', to: '/payslips' },
  { id: 'hr-documents', label: 'HR documents', icon: 'msg', to: '/hr-documents' },
  { id: 'profile', label: 'Profile', icon: 'user', to: '/profile' },
  { id: 'policies', label: 'Policies', icon: 'flag', to: '/hr-documents' },
  { id: 'payslips', label: 'Payslips', icon: 'tag', to: '/payslips' },
  { id: 'directory', label: 'Directory', icon: 'users', to: '/profile/directory' },
  { id: 'org-view', label: 'Org view', icon: 'kanban', to: '/profile/org' },
];
