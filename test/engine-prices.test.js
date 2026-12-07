import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINES } from '../src/engines.js';
import { normalizeProfile, setEngine } from '../src/profile.js';

test('paid engines are priced around 10,000 DC and the starter engine remains free', () => {
  assert.equal(ENGINES.inline.price, 0);
  const paid = Object.entries(ENGINES).filter(([id]) => id !== 'inline');
  assert.equal(paid.length, 4);
  for (const [, engine] of paid) {
    assert.ok(Number.isSafeInteger(engine.price));
    assert.ok(engine.price >= 8_000 && engine.price <= 12_000);
  }
  assert.equal(paid.reduce((total, [, engine]) => total + engine.price, 0) / paid.length, 9_500);
});

test('each engine enforces its exact price and does not charge again for an owned engine', () => {
  for (const [id, engine] of Object.entries(ENGINES)) {
    if (id === 'inline') continue;
    const short = normalizeProfile({ credits: engine.price - 1 });
    const before = JSON.stringify(short);
    assert.equal(setEngine(short, id), false, `${engine.name} cannot be bought below its price`);
    assert.equal(JSON.stringify(short), before);
    const buyer = normalizeProfile({ credits: engine.price });
    assert.equal(setEngine(buyer, id), true);
    assert.equal(buyer.credits, 0);
    assert.equal(buyer.engineType, id);
    const restored = normalizeProfile(JSON.parse(JSON.stringify(buyer)));
    assert.equal(setEngine(restored, 'inline'), true);
    assert.equal(setEngine(restored, id), true);
    assert.equal(restored.credits, 0);
    assert.ok(restored.ownedEngines.includes(id));
  }
});
