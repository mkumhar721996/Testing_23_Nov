import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DefectAgeingReport from './DefectAgeingReport';
import type { DefectAgeingResponse } from './types';

const response = (counts: number[], totalDefects = 6): DefectAgeingResponse => ({
  projectId: 'p1',
  totalDefects,
  openDefects: counts.reduce((a, b) => a + b, 0),
  buckets: ['0–7 days', '8–14 days', '15–30 days', '31+ days'].map((label, i) => ({
    key: label,
    label,
    count: counts[i],
  })),
});

describe('DefectAgeingReport', () => {
  it('shows the count of each bucket in the table and the total', () => {
    render(<DefectAgeingReport data={response([1, 2, 2, 1])} />);
    const expected: [string, string][] = [
      ['0–7 days', '1'],
      ['8–14 days', '2'],
      ['15–30 days', '2'],
      ['31+ days', '1'],
    ];
    for (const [label, count] of expected) {
      const row = screen.getByRole('row', { name: (name) => name.startsWith(label) });
      expect(within(row).getByText(count)).toBeInTheDocument();
    }
    expect(screen.getByText('6')).toBeInTheDocument();
  });

  it('draws a bar chart described by its values', () => {
    render(<DefectAgeingReport data={response([1, 2, 2, 1])} />);
    expect(
      screen.getByRole('img', {
        name: 'Bar chart of open defects by age: 0–7 days 1, 8–14 days 2, 15–30 days 2, 31+ days 1',
      }),
    ).toBeInTheDocument();
  });

  it('shows the empty state with a Create defect link instead of a chart when nothing exists', () => {
    render(<DefectAgeingReport data={response([0, 0, 0, 0], 0)} />);
    expect(screen.getByRole('heading', { name: 'No defects found' })).toBeInTheDocument();
    expect(screen.getByText(/Create the first one to get started/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Bar chart/ })).toBeNull();
    const empty = screen.getByRole('heading', { name: 'No defects found' }).closest('.empty-state');
    expect(
      within(empty as HTMLElement).getByRole('link', { name: 'Create defect' }),
    ).toHaveAttribute('href', '#/defects/new');
  });

  it('shows the all-closed copy and the call-to-action when no defect is open', () => {
    render(<DefectAgeingReport data={response([0, 0, 0, 0], 2)} />);
    expect(screen.getByRole('heading', { name: 'No defects found' })).toBeInTheDocument();
    expect(screen.getByText(/Every defect in this project is closed/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Bar chart/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Create defect' })).toHaveAttribute(
      'href',
      '#/defects/new',
    );
  });
});
