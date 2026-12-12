/** Schedule choices (cron, Asia/Kolkata time). */
export const SCHEDULES = [
  { value: "", label: "Manual only" },
  { value: "0 * * * *", label: "Every hour" },
  { value: "0 */3 * * *", label: "Every 3 hours" },
  { value: "0 */6 * * *", label: "Every 6 hours" },
  { value: "0 6,18 * * *", label: "Twice a day (06:00, 18:00)" },
  { value: "0 3 * * *", label: "Daily at 03:00" },
];

export function scheduleLabel(cron: string | null) {
  if (!cron) return "Manual";
  return SCHEDULES.find((s) => s.value === cron)?.label ?? `Cron: ${cron}`;
}
