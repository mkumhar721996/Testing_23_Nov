import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { greetingFor } from './greeting';
import { RECENT_APPS } from './shortcuts';
import type { MeState } from './useMe';
import './home.css';

export default function HomePage({ me }: { me: MeState }) {
  const loading = me.status === 'loading';
  return (
    <div className="page" data-layout="dashboard" aria-busy={loading}>
      <div className="page-header">
        {loading ? (
          <div className="skeleton home-greeting-skeleton" />
        ) : (
          <h1 className="text-3xl">{greetingFor(new Date().getHours(), me.firstName)}</h1>
        )}
      </div>
      <section className="card" aria-labelledby="recent-apps-heading">
        <div className="card-header">
          <h2 className="text-xl" id="recent-apps-heading">
            Recent apps
          </h2>
        </div>
        <ul className="apps-grid">
          {RECENT_APPS.map((app) => (
            <li key={app.id}>
              {loading ? (
                <div className="skeleton app-tile-skeleton" />
              ) : (
                <Link className="app-tile" to={app.to}>
                  <span className="app-tile-icon">
                    <Icon name={app.icon} />
                  </span>
                  <span>{app.label}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
