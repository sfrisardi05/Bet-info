function kickoffDate(fixture) {
  const day = String(fixture.date || "").slice(0, 10);
  const kickoff = String(fixture.kickoff || "");
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(day) || !/^\\d{1,2}:\\d{2}$/.test(kickoff)) return null;
  const value = new Date(day + "T" + kickoff.padStart(5, "0") + ":00-03:00");
  return Number.isNaN(value.getTime()) ? null : value;
}

function isWithinUpcomingWindow(fixture, now = new Date(), windowMinutes = 60) {
  const when = kickoffDate(fixture);
  if (!when) return false;
  const minutes = (when.getTime() - now.getTime()) / 60000;
  return minutes > 0 && minutes <= windowMinutes;
}

module.exports = { kickoffDate, isWithinUpcomingWindow };
