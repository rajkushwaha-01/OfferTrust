export const ROLE_LABELS = {
  candidate: 'Candidate',
  hr: 'HR Recruiter',
  company_admin: 'Company Admin',
  placement_coordinator: 'Placement Coordinator',
  platform_admin: 'Platform Admin',
};

export const ROLE_HOME_PATHS = {
  candidate: '/dashboard/candidate',
  hr: '/dashboard/hr',
  company_admin: '/dashboard/company-admin',
  placement_coordinator: '/dashboard/placement',
  platform_admin: '/dashboard/admin',
};

export const ROLE_NAV_ITEMS = {
  candidate: [
    { label: 'Overview', to: '/dashboard/candidate', icon: 'LayoutGrid' },
    { label: 'My Offers', to: '/dashboard/candidate/offers', icon: 'FileText' },
    { label: 'My Passport', to: '/dashboard/candidate/passport', icon: 'ShieldCheck' },
    { label: 'Upload & Verify', to: '/dashboard/candidate/verify', icon: 'FileSearch' },
    { label: 'Privacy & Consent', to: '/dashboard/candidate/privacy', icon: 'Lock' },
    { label: 'Fraud & Appeals', to: '/dashboard/governance', icon: 'Flag' },
    { label: 'Notifications', to: '/dashboard/notifications', icon: 'Bell' },
    { label: 'Profile & Settings', to: '/dashboard/settings', icon: 'Settings' },
  ],
  hr: [
    { label: 'Overview', to: '/dashboard/hr', icon: 'LayoutGrid' },
    { label: 'Company Onboarding', to: '/dashboard/hr/onboarding', icon: 'Building2' },
    { label: 'Issue Offer', to: '/dashboard/hr/issue', icon: 'FilePlus2' },
    { label: 'Offer Register', to: '/dashboard/hr/offers', icon: 'FileText' },
    { label: 'Verify Offer', to: '/dashboard/hr/verify', icon: 'FileSearch' },
    { label: 'Candidate Access', to: '/dashboard/hr/candidate-access', icon: 'Lock' },
    { label: 'Fraud & Appeals', to: '/dashboard/governance', icon: 'Flag' },
    { label: 'Notifications', to: '/dashboard/notifications', icon: 'Bell' },
    { label: 'Profile & Settings', to: '/dashboard/settings', icon: 'Settings' },
  ],
  company_admin: [
    { label: 'Overview', to: '/dashboard/company-admin', icon: 'LayoutGrid' },
    { label: 'Company & HR Team', to: '/dashboard/company-admin/team', icon: 'Building2' },
    { label: 'Company Offers', to: '/dashboard/company-admin/offers', icon: 'FileText' },
    { label: 'Company Audit', to: '/dashboard/company-admin/audit', icon: 'ScrollText' },
    { label: 'Appeals', to: '/dashboard/governance', icon: 'Flag' },
    { label: 'Notifications', to: '/dashboard/notifications', icon: 'Bell' },
    { label: 'Profile & Settings', to: '/dashboard/settings', icon: 'Settings' },
  ],
  placement_coordinator: [
    { label: 'Overview', to: '/dashboard/placement', icon: 'LayoutGrid' },
    { label: 'Notifications', to: '/dashboard/notifications', icon: 'Bell' },
    { label: 'Profile & Settings', to: '/dashboard/settings', icon: 'Settings' },
  ],
  platform_admin: [
    { label: 'Overview', to: '/dashboard/admin', icon: 'LayoutGrid' },
    { label: 'Company Queue', to: '/dashboard/admin/companies', icon: 'ShieldCheck' },
    { label: 'Fraud & Blacklist', to: '/dashboard/admin/governance', icon: 'Flag' },
    { label: 'Global Audit', to: '/dashboard/admin/audit', icon: 'ScrollText' },
    { label: 'Notifications', to: '/dashboard/notifications', icon: 'Bell' },
    { label: 'Profile & Settings', to: '/dashboard/settings', icon: 'Settings' },
  ],
};

export function getHomePathForRole(role) {
  return ROLE_HOME_PATHS[role] || '/dashboard';
}
