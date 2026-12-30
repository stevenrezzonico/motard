import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR } from '../src/fog.js';
import { FOG_DENSITY } from '../src/look.js';

test('through the haze the far edge of the lot stays readable, and the end of the land is gone', () => {
  const through = (metres) => { const far = metres * FOG_DENSITY; return Math.exp(-far * (AIR.near + AIR.deep * far * far)); };
  assert.ok(through(160) > 0.9 && through(300) > 0.7, `${through(160)}, ${through(300)}`);
  assert.ok(through(780) < 0.03, `${through(780)}`);
});
