import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINES, peakHorsepower } from '../src/engines.js';
import { vehicleTune } from '../src/profile.js';
import { puristTune } from '../src/purist.js';

test('horsepower converts torque and RPM into mechanical hp', () => {
  assert.equal(peakHorsepower({ torqueNm: 355, turbo: 0,
    powertrain: { idle: 1000, redline: 7120.909, band: [1, 1, 1] } }), 355);
});

test('fitted power upgrades increase horsepower while tyres, chassis and nitro capacity do not', () => {
  const values = new Set();
  for (const id of Object.keys(ENGINES)) {
    const stock = vehicleTune({}, id), base = peakHorsepower(stock);
    assert.ok(Number.isSafeInteger(base) && base > 0);
    values.add(base);
    for (const upgrade of ['engine', 'turbo', 'supercharger']) assert.ok(peakHorsepower(vehicleTune({ [upgrade]: 7 }, id)) > base);
    assert.equal(peakHorsepower(vehicleTune({ handling: 7, aero: 7, nitro: 7, tyre: 'wet' }, id)), base);
    assert.ok(peakHorsepower(puristTune(vehicleTune({ engine: 7, supercharger: 7, turbo: 7 }, id))) < peakHorsepower(vehicleTune({ engine: 7, supercharger: 7, turbo: 7 }, id)));
  }
  assert.equal(values.size, 5);
});
