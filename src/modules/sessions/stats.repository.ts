import { prisma } from "../../config/database.js";

export interface DailyTotals {
  daysAgo: number;
  todayWeekday: number;
  sessions: number;
  focusSessions: number;
  minutes: number;
}

export function getDailyTotals(userId: string, now: Date) {
  return prisma.$queryRaw<DailyTotals[]>`
    WITH preference AS (
      SELECT COALESCE((SELECT timezone FROM timer_settings WHERE "userId" = ${userId}), 'UTC') AS zone
    ), calendar AS (
      SELECT zone, (${now}::timestamptz AT TIME ZONE zone)::date AS today FROM preference
    ), daily AS (
      SELECT (s."completedAt" AT TIME ZONE 'UTC' AT TIME ZONE c.zone)::date AS day,
             COUNT(*)::int AS sessions,
             COUNT(*) FILTER (WHERE type = 'focus')::int AS focus_sessions,
             COALESCE(SUM("durationMinutes") FILTER (WHERE type = 'focus'), 0)::float8 AS minutes
        FROM focus_session s CROSS JOIN calendar c
       WHERE s."userId" = ${userId} AND s."completedAt" <= (${now}::timestamptz AT TIME ZONE 'UTC')
       GROUP BY day
    )
    SELECT c.today - COALESCE(d.day, c.today) AS "daysAgo",
           EXTRACT(DOW FROM c.today)::int AS "todayWeekday",
           COALESCE(d.sessions, 0) AS sessions, COALESCE(d.focus_sessions, 0) AS "focusSessions",
           COALESCE(d.minutes, 0) AS minutes
      FROM calendar c LEFT JOIN daily d ON true
  `;
}
