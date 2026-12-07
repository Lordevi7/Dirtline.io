const count = value => Number.isSafeInteger(value) ? Math.max(0, Math.min(1_000_000, value)) : 0;

function validTime(value) {
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function normalizeQuickRecords(raw, courseCount) {
  return Array.from({ length: courseCount }, (_, index) => {
    const record = raw?.[index];
    const finishes = count(record?.finishes);
    const wins = Math.min(finishes, count(record?.wins));
    const bestRank = finishes && Number.isInteger(record?.bestRank) && record.bestRank >= 1 && record.bestRank <= 6
      ? record.bestRank : null;
    return {
      finishes,
      wins,
      bestRank,
      bestTime: finishes ? validTime(record?.bestTime) : null,
      bestLap: finishes ? validTime(record?.bestLap) : null,
    };
  });
}

export function applyQuickRecord(profile, courseIndex, rank, time, bestLap) {
  if (!Array.isArray(profile?.quickRecords) || !Number.isInteger(courseIndex)
    || courseIndex < 0 || courseIndex >= profile.quickRecords.length
    || !Number.isInteger(rank) || rank < 1 || rank > 6
    || validTime(time) === null || validTime(bestLap) === null) return null;

  const record = profile.quickRecords[courseIndex];
  const previous = { bestTime: record.bestTime, bestLap: record.bestLap };
  record.finishes = Math.min(1_000_000, record.finishes + 1);
  record.wins = Math.min(record.finishes, record.wins + Number(rank === 1));
  record.bestRank = Math.min(record.bestRank ?? 6, rank);
  record.bestTime = Math.min(record.bestTime ?? Infinity, time);
  record.bestLap = Math.min(record.bestLap ?? Infinity, bestLap);

  return {
    record,
    newBestTime: previous.bestTime === null || time < previous.bestTime,
    newBestLap: previous.bestLap === null || bestLap < previous.bestLap,
  };
}
