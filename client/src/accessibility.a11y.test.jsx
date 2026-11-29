import { Suspense } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { axe, toHaveNoViolations } from 'jest-axe';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import DashboardHome from './pages/DashboardHome';
import LandingPage from './pages/auth/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import PassportVerifyPage from './pages/public/PassportVerifyPage';
import DashboardLayout from './layouts/DashboardLayout';

const mocks = vi.hoisted(() => ({
  auth: {},
  getAnalytics: vi.fn(),
  getUnreadCount: vi.fn(),
}));

vi.mock('./context/AuthContext', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('./services/analyticsService', () => ({
  getDashboardAnalytics: mocks.getAnalytics,
}));

vi.mock('./services/notificationService', () => ({
  getUnreadCount: mocks.getUnreadCount,
}));

vi.mock('./services/authService', () => ({
  resendEmailVerification: vi.fn(),
}));

vi.mock('./services/api', () => ({
  extractErrorMessage: (_error, fallback) => fallback,
  default: {},
}));

expect.extend(toHaveNoViolations);

beforeEach(() => {
  mocks.auth = {
    user: null,
    isAuthenticated: false,
    login: vi.fn(),
    register: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(null),
    logout: vi.fn(),
  };
  mocks.getAnalytics.mockResolvedValue({
    kpis: {
      totalOffers: 0,
      verifiedOffers: 0,
      pendingOffers: 0,
      rejectedOffers: 0,
    },
    statusDistribution: [],
  });
  mocks.getUnreadCount.mockResolvedValue(0);
});

afterEach(cleanup);

async function assertAccessible(container) {
  const results = await axe(container);
  expect(results).toHaveNoViolations();
  expect(container.querySelector('a[href="#main-content"]')).not.toBeNull();
}

test('landing page has no axe violations', async () => {
  const { container } = render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>
  );
  expect(
    screen
      .getAllByRole('link', { name: 'Offer Passport' })
      .every((link) => link.getAttribute('href') === '/passport/verify')
  ).toBe(true);
  await assertAccessible(container);
});

test('login page has no axe violations', async () => {
  const { container } = render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>
  );
  await assertAccessible(container);
});

test('register page has no axe violations', async () => {
  const { container } = render(
    <MemoryRouter>
      <RegisterPage />
    </MemoryRouter>
  );
  await assertAccessible(container);
});

test('passport verifier has no axe violations', async () => {
  const { container } = render(
    <MemoryRouter initialEntries={['/passport/verify']}>
      <Routes>
        <Route path="/passport/verify" element={<PassportVerifyPage />} />
      </Routes>
    </MemoryRouter>
  );
  await assertAccessible(container);
});

test('candidate dashboard has no axe violations', async () => {
  mocks.auth.user = {
    _id: 'candidate-1',
    role: 'candidate',
    name: 'Test Candidate',
    email: 'candidate@example.test',
  };
  const { container } = render(
    <MemoryRouter initialEntries={['/dashboard/candidate']}>
      <Suspense fallback={<div>Loading dashboard...</div>}>
        <Routes>
          <Route path="/dashboard" element={<DashboardLayout />}>
            <Route path="candidate" element={<DashboardHome />} />
          </Route>
        </Routes>
      </Suspense>
    </MemoryRouter>
  );

  await screen.findByText('Offer Status Summary');
  expect(screen.getByRole('link', { name: 'My Passport' })).not.toBeNull();
  await assertAccessible(container);
});
