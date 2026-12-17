import test from 'node:test';
import assert from 'node:assert/strict';
import { allocate } from '../src/lib/allocate.js';
import { formatSlip } from '../src/lib/slip.js';

const R = (...keys) => keys.map((k, i) => ({ key: k, numbers: k[0] === k[1] ? [k] : [k, k[1] + k[0]], rank: i + 1 }));

test('slip text, both', () => {
  const allocation = allocate({ budget: 60, count: 2, mode: 'both', ranked: R('06', '08') });
  assert.equal(formatSlip({ drawDate: '2026-12-17', mode: 'both', allocation }),
    'งวด 17 ธ.ค. 69 (บน+ล่าง)\n06 = 10×10\n60 = 10×10\n08 = 5×5\n80 = 5×5\nรวม 60 บาท');
});

test('slip text, top', () => {
  const allocation = allocate({ budget: 60, count: 2, mode: 'top', ranked: R('06', '08') });
  assert.equal(formatSlip({ drawDate: '2026-12-17', mode: 'top', allocation }),
    'งวด 17 ธ.ค. 69 (บน)\n06 บน 20\n60 บน 20\n08 บน 10\n80 บน 10\nรวม 60 บาท');
});

test('slip text, bottom', () => {
  const allocation = allocate({ budget: 20, count: 1, mode: 'bottom', ranked: R('77') });
  assert.equal(formatSlip({ drawDate: '2027-01-02', mode: 'bottom', allocation }),
    'งวด 2 ม.ค. 70 (ล่าง)\n77 ล่าง 20\nรวม 20 บาท');
});
