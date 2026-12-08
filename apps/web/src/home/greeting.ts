export function greetingFor(hour: number, firstName: string | null): string {
  const base = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const name = firstName?.trim();
  return name ? `${base}, ${name}` : base;
}
