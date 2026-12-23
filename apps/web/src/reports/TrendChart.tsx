import { Chart, registerables } from 'chart.js';
import { useEffect, useRef } from 'react';
import type { TrendPoint } from './types';
import { weekLabel } from './week-label';

Chart.register(...registerables);

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export default function TrendChart({
  weeks,
  projectName,
}: {
  weeks: TrendPoint[];
  projectName: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const open = token('--color-viz-1');
    const closed = token('--color-viz-2');
    const grid = token('--color-border');
    const muted = token('--color-fg-muted');
    const chart = new Chart(canvas.current, {
      type: 'line',
      data: {
        labels: weeks.map((w) => weekLabel(w.weekStart)),
        datasets: [
          {
            label: 'Open defects',
            data: weeks.map((w) => w.open),
            borderColor: open,
            backgroundColor: open,
            pointStyle: 'circle',
            pointRadius: 4,
            tension: 0.2,
          },
          {
            label: 'Closed defects',
            data: weeks.map((w) => w.closed),
            borderColor: closed,
            backgroundColor: closed,
            pointStyle: 'triangle',
            pointRadius: 5,
            borderDash: [6, 4],
            tension: 0.2,
          },
        ],
      },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false } },
        scales: {
          x: {
            grid: { color: grid },
            ticks: { color: muted },
            title: { display: true, text: 'Week starting', color: muted },
          },
          y: {
            beginAtZero: true,
            grid: { color: grid },
            ticks: { color: muted, precision: 0 },
            title: { display: true, text: 'Defects', color: muted },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [weeks]);

  const last = weeks[weeks.length - 1];
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label={`Line chart of open and closed defect counts per week for ${projectName}, ${weeks.length} weeks ending the week of ${weekLabel(last.weekStart)}. The weekly counts are in the table beside it.`}
    />
  );
}
