import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES } from '../src/courses.js';
import { normalizeProfile } from '../src/profile.js';
import { applyQuickRecord, normalizeQuickRecords } from '../src/quick-records.js';

test('Quick Race records normalize to one clean result per circuit', () => {
  const records = normalizeQuickRecords([
    { finishes: 3, wins: 2, bestRank: 1, bestTime: 312.4, bestLap: 101.8 },
    { finishes: 2, wins: 9, bestRank: 9, bestTime: -1, bestLap: Infinity },
  ], COURSES.length);

  assert.equal(records.length, COURSES.length);
  assert.deepEqual(records[0], { finishes: 3, wins: 2, bestRank: 1, bestTime: 312.4, bestLap: 101.8 });
  assert.deepEqual(records[1], { finishes: 2, wins: 2, bestRank: null, bestTime: null, bestLap: null });
  assert.deepEqual(records[2], { finishes: 0, wins: 0, bestRank: null, bestTime: null, bestLap: null });
});

test('Quick Race records keep best marks and report improvements by course', () => {
  const profile = normalizeProfile({ quickRecords: [
    { finishes: 1, wins: 0, bestRank: 3, bestTime: 340, bestLap: 110 },
  ] });

  const firstImprovement = applyQuickRecord(profile, 0, 1, 330, 108);
  assert.deepEqual(firstImprovement, {
    record: { finishes: 2, wins: 1, bestRank: 1, bestTime: 330, bestLap: 108 },
    newBestTime: true,
    newBestLap: true,
  });

  const slowerFinish = applyQuickRecord(profile, 0, 2, 350, 112);
  assert.equal(slowerFinish.newBestTime, false);
  assert.equal(slowerFinish.newBestLap, false);
  assert.deepEqual(profile.quickRecords[0], { finishes: 3, wins: 1, bestRank: 1, bestTime: 330, bestLap: 108 });
  assert.equal(profile.quickRecords[1].finishes, 0, 'another circuit keeps its own record');
});

test('invalid and non Quick Race results cannot change stored records', () => {
  const profile = normalizeProfile(null);
  const before = structuredClone(profile.quickRecords);
  assert.equal(applyQuickRecord(profile, -1, 1, 300, 100), null);
  assert.equal(applyQuickRecord(profile, 0, 1, 300, null), null);
  assert.equal(applyQuickRecord(profile, 0, 7, 300, 100), null);
  assert.deepEqual(profile.quickRecords, before);
});
