import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

const push = jest.fn();
const refresh = jest.fn();

jest.mock('next/navigation', () => ({
  usePathname: () => '/admin',
  useRouter: () => ({ push, refresh }),
}));

import { AdminSidebar } from '@/app/admin/components/Sidebar';

describe('AdminSidebar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('every sidebar link resolves to a page that exists', () => {
    render(<AdminSidebar />);

    const hrefs = screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href') || '')
      .filter((href) => href !== '/admin/login');

    expect(hrefs).toEqual(['/admin', '/admin/users', '/admin/loobricates']);
  });

  test('does not link to the non-existent /admin/messages or /admin/settings pages', () => {
    render(<AdminSidebar />);

    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') || '');

    expect(hrefs).not.toContain('/admin/messages');
    expect(hrefs).not.toContain('/admin/settings');
    expect(screen.queryByText('Messages')).not.toBeInTheDocument();
    expect(screen.queryByText('Settings')).not.toBeInTheDocument();
  });

  test('still renders the logout control', () => {
    render(<AdminSidebar />);

    expect(screen.getByText('Logout')).toBeInTheDocument();
  });
});
