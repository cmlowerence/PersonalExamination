import {esc} from './html.js';

export function deductionField(label, name, value) {
  return `<label>${label}<span class="deduction-input"><span aria-hidden="true">−</span>
    <input name="${name}" type="number" min="0" max="100000" step="any" inputmode="decimal" required value="${value == null ? '' : esc(Math.abs(value))}">
  </span></label>`;
}

export const signedDeduction = magnitude => magnitude === 0 ? 0 : -magnitude;
