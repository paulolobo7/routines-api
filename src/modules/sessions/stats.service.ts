import { getDailyTotals, type DailyTotals } from "./stats.repository.js";

const weekdays = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

function formatMinutes(total: number) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes}m`;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

export async function getStats(userId: string, now = new Date()) {
  return summarizeDays(await getDailyTotals(userId, now));
}

export function summarizeDays(rows: DailyTotals[]) {
  const days = new Map(rows.map(row => [row.daysAgo, row]));
  const today = days.get(0);
  const active = rows.filter(row => row.focusSessions > 0);
  const totalMinutes = active.reduce((sum, row) => sum + row.minutes, 0);
  const start = today?.focusSessions ? 0 : 1;
  let streak = 0;
  while (days.get(start + streak)?.focusSessions) streak++;

  return {
    focusTimeToday: formatMinutes(today?.minutes ?? 0),
    sessionsToday: today?.sessions ?? 0,
    focusSessionsToday: today?.focusSessions ?? 0,
    streak,
    averagePerDay: formatMinutes(active.length ? Math.round(totalMinutes / active.length) : 0),
    last7Days: Array.from({ length: 7 }, (_, index) => {
      const daysAgo = 6 - index;
      return {
        day: weekdays[(rows[0].todayWeekday - daysAgo + 7) % 7],
        minutes: days.get(daysAgo)?.minutes ?? 0,
      };
    }),
  };
}
