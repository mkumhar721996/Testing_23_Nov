import { useState } from 'react';
import { Icon } from '../components/Icon';
import EmptyWorkState from '../my-work/EmptyWorkState';
import { useMyWork } from '../my-work/useMyWork';
import TrendReport from './TrendReport';
import { useDefectTrend } from './useDefectTrend';
import '../dashboard/dashboard.css';
import './reports.css';

const STORAGE_KEY = 'reports.projectId';
const EMPTY_GUIDANCE =
  'The open vs closed trend appears here once this project has a defect. Create the first one to get started.';

function LoadingReport() {
  return (
    <div aria-busy="true">
      <div className="grid grid-3">
        {[0, 1, 2].map((n) => (
          <div key={n} className="card stat-card">
            <span className="skeleton" />
            <span className="skeleton rep-skel-short" />
          </div>
        ))}
      </div>
      <div className="card rep-skel rep-state rep-skel-chart">
        <span className="skeleton" />
        <span className="skeleton rep-skel-medium" />
      </div>
    </div>
  );
}

function ErrorAlert({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="alert alert-danger" role="alert">
      <Icon name="flag" />
      <div className="stack-sm dash-alert-text">
        <strong>We couldn't load the trend report</strong>
        <span>Your defects are safe. Check your connection and try again.</span>
      </div>
      <button className="btn btn-secondary" type="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

function RestrictedState() {
  return (
    <section className="card">
      <div className="empty-state">
        <Icon name="users" size="lg" />
        <h2 className="text-2xl">No reports for your role</h2>
        <p className="empty-guidance">
          Reports are available to Project admins and Triager/QA. Your open defects and project
          counts are on the dashboard.
        </p>
        <a className="btn btn-secondary" href="#/">
          Go to dashboard
        </a>
      </div>
    </section>
  );
}

function ProjectReport({ projectId, projectName }: { projectId: string; projectName: string }) {
  const { state, retry } = useDefectTrend(projectId);
  return (
    <div aria-live="polite">
      {state.status === 'loading' && <LoadingReport />}
      {state.status === 'error' && <ErrorAlert onRetry={retry} />}
      {state.status === 'restricted' && <RestrictedState />}
      {state.status === 'ready' &&
        (state.data.hasDefects ? (
          <TrendReport weeks={state.data.weeks} projectName={projectName} />
        ) : (
          <EmptyWorkState guidance={EMPTY_GUIDANCE} />
        ))}
    </div>
  );
}

export default function ReportsPage() {
  const { state, retry } = useMyWork();
  const [chosen, setChosen] = useState(() => localStorage.getItem(STORAGE_KEY));

  const projects = state.status === 'ready' ? state.data.projects : [];
  const selected = projects.find((p) => p.id === chosen) ?? projects[0];

  const choose = (id: string) => {
    localStorage.setItem(STORAGE_KEY, id);
    setChosen(id);
  };

  return (
    <main className="dashboard-content">
      <div className="page" data-layout="dashboard">
        <header className="page-header">
          <h1 className="page-title">Reports</h1>
        </header>
        <div className="page-body">
          {state.status === 'loading' && <LoadingReport />}
          {state.status === 'error' && <ErrorAlert onRetry={retry} />}
          {state.status === 'ready' && !selected && <EmptyWorkState guidance={EMPTY_GUIDANCE} />}
          {selected && (
            <>
              <div className="rep-bar">
                <div className="field">
                  <label htmlFor="reports-project">Project</label>
                  <select
                    id="reports-project"
                    className="select"
                    value={selected.id}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="rep-hint">Trend for the project selected in the switcher.</span>
              </div>
              <ProjectReport projectId={selected.id} projectName={selected.name} />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
