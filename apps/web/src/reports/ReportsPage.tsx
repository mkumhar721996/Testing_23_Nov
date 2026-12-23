import { useState } from 'react';
import DefectAgeingReport from './DefectAgeingReport';
import { useDefectAgeing, useReportProjects } from './useReports';
import type { ProjectRole, ReportProject } from './types';
import '../dashboard/dashboard.css';
import './reports.css';

const REPORT_ROLES: ProjectRole[] = ['Project admin', 'Triager/QA'];

function LoadingReport() {
  return (
    <div className="rep-grid" aria-busy="true" aria-label="Loading the defect ageing report">
      <div className="card skel-box">
        <span className="skeleton" />
        <span className="skeleton" />
        <span className="skeleton rep-skel-short" />
      </div>
      <div className="card skel-box">
        <span className="skeleton" />
        <span className="skeleton rep-skel-narrow" />
      </div>
    </div>
  );
}

function ErrorAlert({ retry }: { retry: () => void }) {
  return (
    <div className="alert alert-danger" role="alert">
      <svg className="icon" aria-hidden="true">
        <use href="#i-flag" />
      </svg>
      <div className="stack-sm dash-alert-text">
        <strong>We couldn't load the defect ageing report</strong>
        <span>Your defects are safe. Check your connection and try again.</span>
      </div>
      <button className="btn btn-secondary" type="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

function NoAccess() {
  return (
    <section className="card">
      <div className="empty-state">
        <h3 className="text-2xl">No reports for your role</h3>
        <p className="empty-guidance">
          Reports are for Project admins and Triager/QA. Your dashboard still shows your open
          defects and project health.
        </p>
        <a className="btn btn-secondary" href="#/">
          Go to dashboard
        </a>
      </div>
    </section>
  );
}

function AgeingSection({ projectId }: { projectId: string }) {
  const { state, retry } = useDefectAgeing(projectId);
  if (state.status === 'loading') return <LoadingReport />;
  if (state.status === 'error') return <ErrorAlert retry={retry} />;
  return <DefectAgeingReport data={state.data} />;
}

function ProjectReports({ projects }: { projects: ReportProject[] }) {
  const [selectedId, setSelectedId] = useState(projects[0]?.id);
  const selected = projects.find((p) => p.id === selectedId);
  const canSeeReport = !!selected && REPORT_ROLES.includes(selected.role);

  return (
    <>
      {canSeeReport && <h2 className="text-xl">Defect ageing</h2>}
      <div className="rep-bar">
        <label className="field-label" htmlFor="rep-project">
          Project
        </label>
        <select
          id="rep-project"
          className="select"
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <span className="rep-hint">Showing the project selected in the switcher.</span>
      </div>
      {canSeeReport ? <AgeingSection key={selected.id} projectId={selected.id} /> : <NoAccess />}
    </>
  );
}

export default function ReportsPage() {
  const { state, retry } = useReportProjects();

  return (
    <main className="dashboard-content">
      <div className="page" data-layout="dashboard">
        <header className="page-header">
          <h1 className="page-title">Reports</h1>
          <div className="page-actions">
            <a className="btn btn-primary" href="#/defects/new">
              <svg className="icon" aria-hidden="true">
                <use href="#i-plus" />
              </svg>
              Create defect
            </a>
          </div>
        </header>
        <div className="page-body">
          {state.status === 'loading' && <LoadingReport />}
          {state.status === 'error' && <ErrorAlert retry={retry} />}
          {state.status === 'ready' &&
            (state.data.length === 0 ? (
              <NoAccess />
            ) : (
              <ProjectReports projects={state.data} />
            ))}
        </div>
      </div>
    </main>
  );
}
