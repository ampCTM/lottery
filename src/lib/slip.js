// Text slip to paste to the dealer (e.g. in LINE).
import { formatThaiDate } from './dates.js';

const MODE_LABEL = { top: 'บน', bottom: 'ล่าง', both: 'บน+ล่าง' };

/**
 * @param {{drawDate:string, mode:import('./stats.js').Mode, allocation:import('./allocate.js').Allocation}} args
 * @returns {string}
 */
export function formatSlip({ drawDate, mode, allocation }) {
  const lines = [`งวด ${formatThaiDate(drawDate, 'slip')} (${MODE_LABEL[mode]})`];
  for (const item of allocation.items) {
    for (const n of item.numbers) {
      if (mode === 'both') lines.push(`${n} = ${item.perLine}×${item.perLine}`);
      else lines.push(`${n} ${MODE_LABEL[mode]} ${item.perLine}`);
    }
  }
  lines.push(`รวม ${allocation.total} บาท`);
  return lines.join('\n');
}
