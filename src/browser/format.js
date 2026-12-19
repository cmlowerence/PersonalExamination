export function clock(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':');
}

export function timeText(ms) {
  if (ms === null) return '—';
  if (ms < 1000) return '<1 sec';
  const seconds = Math.floor(ms / 1000), minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} min ${seconds % 60} sec` : `${seconds} sec`;
}

export const quantity = (count, singular, plural = singular + 's') => `${count} ${count === 1 ? singular : plural}`;
