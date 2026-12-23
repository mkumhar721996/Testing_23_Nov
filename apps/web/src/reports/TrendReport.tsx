import TrendChart from './TrendChart';
import type { TrendPoint } from './types';
import { weekLabel } from './week-label';

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card stat-card">
      <div className="stat">
        <span className="stat-label">{label}</span>
        <span className="stat-value">{value}</span>
        <span className="rep-hint">{note}</span>
      </div>
    </div>
  );
}

const cell = (n: number) => <td className={n ? 'num' : 'num rep-zero'}>{n}</td>;

export default function TrendReport({
  weeks,
  projectName,
}: {
  weeks: TrendPoint[];
  projectName: string;
}) {
  const first = weeks[0];
  const last = weeks[weeks.length - 1];
  const change = last.open - first.open;
  return (
    <>
      <div className="grid grid-3">
        <Stat label="Open now" value={String(last.open)} note={`This week, week of ${weekLabel(last.weekStart)}`} />
        <Stat label="Closed so far" value={String(last.closed)} note="Closed in this project to date" />
        <Stat
          label="Open change over 12 weeks"
          value={`${change > 0 ? '+' : ''}${change}`}
          note={`Compared with week of ${weekLabel(first.weekStart)}`}
        />
      </div>
      <div className="split rep-body">
        <section className="card" aria-labelledby="trend-chart-title">
          <h2 className="text-xl rep-card-title" id="trend-chart-title">
            Open vs closed defects, last 12 weeks
          </h2>
          <div className="rep-legend">
            <span>
              <i className="rep-key" />
              Open defects
            </span>
            <span>
              <i className="rep-key closed" />
              Closed defects
            </span>
          </div>
          <div className="rep-chart-wrap">
            <TrendChart weeks={weeks} projectName={projectName} />
          </div>
        </section>
        <section aria-labelledby="trend-table-title">
          <h2 className="text-xl rep-table-title" id="trend-table-title">
            Weekly counts
          </h2>
          <div className="table-wrap">
            <table className="table" aria-labelledby="trend-table-title">
              <thead>
                <tr>
                  <th scope="col">Week</th>
                  <th scope="col" className="num">
                    Open
                  </th>
                  <th scope="col" className="num">
                    Closed
                  </th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((w, i) => (
                  <tr key={w.weekStart}>
                    <th scope="row" className="rep-week">
                      {`Week of ${weekLabel(w.weekStart)}${i === weeks.length - 1 ? ' (this week)' : ''}`}
                    </th>
                    {cell(w.open)}
                    {cell(w.closed)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
