import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReportsPage from './ReportsPage';
import { fetchDefectAgeing, fetchReportProjects } from './reports-api';
import type { DefectAgeingResponse, ProjectRole } from './types';

vi.mock('./reports-api', () => ({ fetchReportProjects: vi.fn(), fetchDefectAgeing: vi.fn() }));
const projectsMock = vi.mocked(fetchReportProjects);
const ageingMock = vi.mocked(fetchDefectAgeing);

const withRole = (role: ProjectRole) => [{ id: 'p1', name: 'Payments portal', role }];
const ageing = (
  counts: number[],
  totalDefects = counts.reduce((a, b) => a + b, 0),
): DefectAgeingResponse => ({
  projectId: 'p1',
  totalDefects,
  openDefects: counts.reduce((a, b) => a + b, 0),
  buckets: ['0–7 days', '8–14 days', '15–30 days', '31+ days'].map((label, i) => ({
    key: label,
    label,
    count: counts[i],
  })),
});
const emptyState = async () =>
  (await screen.findByRole('heading', { name: 'No defects found' })).closest(
    '.empty-state',
  ) as HTMLElement;

beforeEach(() => {
  projectsMock.mockReset();
  ageingMock.mockReset();
});

describe('ReportsPage', () => {
  it.each(['Project admin', 'Triager/QA'] as const)(
    'shows the defect ageing report to a %s',
    async (role) => {
      projectsMock.mockResolvedValue(withRole(role));
      ageingMock.mockResolvedValue(ageing([1, 2, 2, 1]));
      render(<ReportsPage />);
      expect(await screen.findByRole('heading', { name: 'Defect ageing' })).toBeInTheDocument();
      expect(await screen.findByRole('img', { name: /Bar chart/ })).toBeInTheDocument();
      expect(ageingMock).toHaveBeenCalledWith('p1', expect.anything());
    },
  );

  it.each(['Reporter', 'Developer'] as const)(
    'shows no report to a %s and does not fetch it',
    async (role) => {
      projectsMock.mockResolvedValue(withRole(role));
      render(<ReportsPage />);
      expect(await screen.findByText('No reports for your role')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Defect ageing' })).toBeNull();
      expect(ageingMock).not.toHaveBeenCalled();
      expect(screen.getByRole('link', { name: 'Go to dashboard' })).toHaveAttribute('href', '#/');
    },
  );

  it.each(['Project admin', 'Triager/QA'] as const)(
    'shows the empty state and call-to-action for a project with no defects (%s)',
    async (role) => {
      projectsMock.mockResolvedValue(withRole(role));
      ageingMock.mockResolvedValue(ageing([0, 0, 0, 0], 0));
      render(<ReportsPage />);
      const empty = await emptyState();
      expect(screen.queryByRole('img', { name: /Bar chart/ })).toBeNull();
      expect(within(empty).getByRole('link', { name: 'Create defect' })).toHaveAttribute(
        'href',
        '#/defects/new',
      );
    },
  );

  it('shows the empty state with the all-closed copy when defects exist but none are open', async () => {
    projectsMock.mockResolvedValue(withRole('Project admin'));
    ageingMock.mockResolvedValue(ageing([0, 0, 0, 0], 2));
    render(<ReportsPage />);
    const empty = await emptyState();
    expect(within(empty).getByText(/Every defect in this project is closed/)).toBeInTheDocument();
    expect(within(empty).getByRole('link', { name: 'Create defect' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Bar chart/ })).toBeNull();
  });

  it('shows a busy skeleton while loading', () => {
    projectsMock.mockReturnValue(new Promise(() => undefined));
    const { container } = render(<ReportsPage />);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('shows an error and fetches again on Try again', async () => {
    projectsMock.mockResolvedValue(withRole('Project admin'));
    ageingMock.mockRejectedValueOnce(new Error('boom'));
    ageingMock.mockResolvedValue(ageing([1, 0, 0, 0]));
    render(<ReportsPage />);
    expect(await screen.findByText("We couldn't load the defect ageing report")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('img', { name: /Bar chart/ })).toBeInTheDocument();
    expect(ageingMock).toHaveBeenCalledTimes(2);
  });

  it('switches project with the select and checks the role of the new project', async () => {
    projectsMock.mockResolvedValue([
      { id: 'p1', name: 'Payments portal', role: 'Project admin' },
      { id: 'p2', name: 'Field service app', role: 'Developer' },
    ]);
    ageingMock.mockResolvedValue(ageing([1, 0, 0, 0]));
    render(<ReportsPage />);
    await screen.findByRole('heading', { name: 'Defect ageing' });
    fireEvent.change(screen.getByLabelText('Project'), { target: { value: 'p2' } });
    expect(await screen.findByText('No reports for your role')).toBeInTheDocument();
    expect(ageingMock).toHaveBeenCalledTimes(1);
  });
});
