import EmptyWorkState from '../my-work/EmptyWorkState';
import AgeingChart from './AgeingChart';
import type { DefectAgeingResponse } from './types';

const NO_DEFECTS =
  'Open defects in this project will be grouped here by how long they have waited. Create the first one to get started.';
const ALL_CLOSED =
  'Every defect in this project is closed, so nothing is waiting. Open defects will be aged here.';

export default function DefectAgeingReport({ data }: { data: DefectAgeingResponse }) {
  if (data.openDefects === 0) {
    return <EmptyWorkState message={data.totalDefects === 0 ? NO_DEFECTS : ALL_CLOSED} />;
  }
  return (
    <div className="rep-grid">
      <section className="card rep-card" aria-labelledby="rep-chart-heading">
        <h3 className="text-xl" id="rep-chart-heading">
          Open defects by days since logged
        </h3>
        <p className="rep-note">
          Open defects only. Reopened defects count as open and are aged from when first logged.
        </p>
        <div className="rep-chart">
          <AgeingChart buckets={data.buckets} />
        </div>
      </section>
      <section className="card rep-card">
        <div className="rep-total">
          <h3 className="text-xl">Open defects</h3>
          <span className="stat-value">{data.openDefects}</span>
        </div>
        <table className="rep-table">
          <thead>
            <tr>
              <th scope="col">Age</th>
              <th scope="col">Defects</th>
            </tr>
          </thead>
          <tbody>
            {data.buckets.map((b) => (
              <tr key={b.key}>
                <th scope="row">{b.label}</th>
                <td>{b.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
