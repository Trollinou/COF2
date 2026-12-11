export function formatAgeWithUnit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d+)\s*(?:ans?)?$/i);
  if (!match) return trimmed;
  const n = Number.parseInt(match[1], 10);
  if (Number.isNaN(n)) return trimmed;
  return `${n} ${n === 1 ? 'an' : 'ans'}`;
}

export function formatWeightWithUnit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g)?$/i);
  if (!match) return trimmed;
  const num = match[1].replace('.', ',');
  const unit = match[2] ? match[2].toLowerCase() : 'kg';
  return `${num} ${unit}`;
}

export function formatHeightWithUnit(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const compactMatch = trimmed.match(/^(\d+)\s*m\s*(\d{1,2})$/i);
  if (compactMatch) {
    const meters = Number.parseInt(compactMatch[1], 10);
    const cmRaw = compactMatch[2];
    const cmPadded = cmRaw.length === 1 ? `${cmRaw}0` : cmRaw;
    if (meters === 0) {
      return `${Number.parseInt(cmPadded, 10)} cm`;
    }
    return `${meters},${cmPadded} m`;
  }

  const explicitMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*(cm|m)$/i);
  if (explicitMatch) {
    return `${explicitMatch[1].replace('.', ',')} ${explicitMatch[2].toLowerCase()}`;
  }

  const bareMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)$/);
  if (!bareMatch) return trimmed;

  const val = Number.parseFloat(trimmed.replace(',', '.'));
  if (!Number.isFinite(val) || val <= 0) return trimmed;

  if (val < 1) {
    return `${Math.round(val * 100)} cm`;
  }

  if (val > 3 && !/[.,]/.test(trimmed)) {
    return `${Math.round(val)} cm`;
  }

  return `${trimmed.replace('.', ',')} m`;
}
