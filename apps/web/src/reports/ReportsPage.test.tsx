import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMyWork } from '../my-work/my-work-api';
import type { MyWorkResponse } from '../my-work/types';
import ReportsPage from './ReportsPage';
import { fetchDefectTrend } from './trend-api';
import type { DefectTrend } from './types';

const chart = vi.hoisted(() => ({ calls: [] as { data: any }[], destroy: vi.fn() }));
vi.mock('chart.js', () => {
  class Chart {
    static register = vi.fn();
    constructor(_canvas: unknown, config: { data: any }) {
      chart.calls.push(config);
    }
    destroy = chart.destroy;
  }
  return { Chart, registerables: [] };
});
vi.mock('./trend-api', () => ({ fetchDefectTrend: vi.fn() }));
vi.mock('../my-work/my-work-api', () => ({ fetchMyWork: vi.fn() }));

const trendMock = vi.mocked(fetchDefectTrend);
const myWorkMock = vi.mocked(fetchMyWork);

const projects = [
  { id: 'p1', name: 'Payments portal' },
  { id: 'p2', name: 'Field service app' },
];
const myWork: MyWorkResponse = {
  openDefects: { items: [], total: 0 },
  recentlyUpdated: [],
  hasAnyDefects: false,
  projects,
};

const MONDAYS = [
  '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09',
  '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21',
];
const trend = (open: number[], closed: number[], hasDefects = true): DefectTrend => ({
  hasDefects,
  weeks: MONDAYS.map((weekStart, i) => ({ weekStart, open: open[i], closed: closed[i] })),
});
const OPEN = [3, 4, 4, 6, 7, 7, 8, 9, 8, 9, 8, 8];
const CLOSED = [1, 1, 2, 2, 3, 4, 4, 5, 7, 8, 9, 11];

beforeEach(() => {
  trendMock.mockReset();
  myWorkMock.mockReset();
  myWorkMock.mockResolvedValue(myWork);
  chart.calls.length = 0;
  chart.destroy.mockReset();
  localStorage.clear();
});

describe('ReportsPage', () => {
  it('shows the stats, the chart and a 12-week table for a project with defects', async () => {
    trendMock.mockResolvedValue({ kind: 'ready', data: trend(OPEN, CLOSED) });
    render(<ReportsPage />);
    expect(
      await screen.findByRole('heading', { name: 'Open vs closed defects, last 12 weeks' }),
    ).toBeInTheDocument();
    const stat = (label: string) =>
      screen.getByText(label).closest('.stat') as HTMLElement;
    expect(within(stat('Open now')).getByText('8')).toBeInTheDocument();
    expect(within(stat('Closed so far')).getByText('11')).toBeInTheDocument();
    expect(within(stat('Open change over 12 weeks')).getByText('+5')).toBeInTheDocument();
    const rows = within(screen.getByRole('table', { name: /Weekly counts/ })).getAllByRole('row');
    expect(rows).toHaveLength(13);
    expect(rows[1]).toHaveTextContent('Week of 5 Oct');
    expect(rows[12]).toHaveTextContent('Week of 21 Dec (this week)');
    expect(
      screen.getByRole('img', { name: /Line chart of open and closed defect counts/ }),
    ).toBeInTheDocument();
    expect(trendMock).toHaveBeenCalledWith('p1', expect.anything());
  });

  it('shows the restricted state and no report on a 403', async () => {
    trendMock.mockResolvedValue({ kind: 'restricted' });
    render(<ReportsPage />);
    expect(
      await screen.findByRole('heading', { name: 'No reports for your role' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to dashboard' })).toHaveAttribute('href', '#/');
    expect(screen.queryByRole('table', { name: /Weekly counts/ })).toBeNull();
    expect(screen.queryByRole('img', { name: /Line chart/ })).toBeNull();
  });

  it('shows "No defects found" and a Create defect link for a project with no defects', async () => {
    trendMock.mockResolvedValue({
      kind: 'ready',
      data: trend(Array(12).fill(0), Array(12).fill(0), false),
    });
    render(<ReportsPage />);
    expect(await screen.findByRole('heading', { name: 'No defects found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create defect' })).toHaveAttribute(
      'href',
      '#/defects/new',
    );
    expect(screen.queryByRole('img', { name: /Line chart/ })).toBeNull();
  });

  it('shows 0 and 0 for the weeks before the first defect and charts 12 labels', async () => {
    const open = [0, 0, 0, 0, 0, 0, 2, 3, 3, 4, 5, 5];
    const closed = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2];
    trendMock.mockResolvedValue({ kind: 'ready', data: trend(open, closed) });
    render(<ReportsPage />);
    const table = await screen.findByRole('table', { name: /Weekly counts/ });
    const rows = within(table).getAllByRole('row').slice(1, 7);
    for (const row of rows) {
      const cells = within(row).getAllByRole('cell');
      expect(cells.map((c) => c.textContent)).toEqual(['0', '0']);
    }
    await waitFor(() => expect(chart.calls.length).toBeGreaterThan(0));
    const { data } = chart.calls[chart.calls.length - 1];
    expect(data.labels).toHaveLength(12);
    expect(data.datasets[0].data.slice(0, 6)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('shows a loading skeleton, then an error that Try again refetches', async () => {
    trendMock.mockRejectedValueOnce(new Error('boom'));
    trendMock.mockResolvedValue({ kind: 'ready', data: trend(OPEN, CLOSED) });
    const { container } = render(<ReportsPage />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(await screen.findByText("We couldn't load the trend report")).toBeInTheDocument();
    expect(
      screen.getByText('Your defects are safe. Check your connection and try again.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: /Weekly counts/ })).toBeInTheDocument();
    expect(trendMock).toHaveBeenCalledTimes(2);
  });

  it('requests the chosen project and remembers the choice', async () => {
    trendMock.mockResolvedValue({ kind: 'ready', data: trend(OPEN, CLOSED) });
    const { unmount } = render(<ReportsPage />);
    const select = await screen.findByLabelText('Project');
    await screen.findByRole('table', { name: /Weekly counts/ });
    fireEvent.change(select, { target: { value: 'p2' } });
    await waitFor(() => expect(trendMock).toHaveBeenCalledWith('p2', expect.anything()));
    expect(localStorage.getItem('reports.projectId')).toBe('p2');
    unmount();
    render(<ReportsPage />);
    await waitFor(() => expect(trendMock).toHaveBeenLastCalledWith('p2', expect.anything()));
  });
});
