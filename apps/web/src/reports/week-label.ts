const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-10-05" -> "5 Oct" */
export function weekLabel(weekStart: string): string {
  const [, month, day] = weekStart.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}
