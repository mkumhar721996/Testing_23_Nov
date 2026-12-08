import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { initialsFor } from '../home/profile';
import { Icon, type IconName } from './Icon';

const NAV_ITEMS: readonly { id: string; label: string; icon: IconName; to: string; end?: boolean }[] =
  [
    { id: 'home', label: 'Home', icon: 'home', to: '/', end: true },
    { id: 'profile', label: 'Profile', icon: 'user', to: '/profile' },
    { id: 'leave', label: 'Leave', icon: 'cal', to: '/leave' },
    { id: 'restaurants', label: 'Restaurants', icon: 'store', to: '/restaurants' },
  ];

export function AppShell({
  children,
  profile,
}: {
  children: ReactNode;
  profile?: { name: string };
}) {
  const [navOpen, setNavOpen] = useState(false);
  return (
    <div className="app-shell" data-shell="sidebar">
      <nav id="app-nav" className="app-nav" aria-label="Main" data-open={navOpen}>
        <Link className="app-brand" to="/">
          <span className="app-brand-mark" aria-hidden="true">
            P
          </span>
          <span>Product</span>
        </Link>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.id}
            className="app-nav-item"
            to={item.to}
            end={item.end}
            onClick={() => setNavOpen(false)}
          >
            <Icon name={item.icon} />
            <span className="app-nav-label">{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="app-main">
        <header className="app-header">
          <button
            className="btn btn-ghost btn-icon app-menu"
            type="button"
            aria-controls="app-nav"
            aria-expanded={navOpen}
            aria-label="Menu"
            onClick={() => setNavOpen((open) => !open)}
          >
            Menu
          </button>
          {profile && (
            <div className="app-profile">
              <span className="app-profile-name">{profile.name}</span>
              <span className="avatar" role="img" aria-label={`${profile.name}, signed in`}>
                {initialsFor(profile.name)}
              </span>
            </div>
          )}
        </header>
        <main className="app-content">{children}</main>
        <footer className="app-footer">Product name · Help · Privacy</footer>
      </div>
    </div>
  );
}
