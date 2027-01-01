// <input type="datetime-local"> has no timezone. The shop runs on India time,
// so that's what these fields mean, wherever the admin's computer is.

const IST_MS = 5.5 * 60 * 60 * 1000;

export function toIstInput(iso?: string): string {
  return iso ? new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 16) : "";
}

export function fromIstInput(value: string): string | undefined {
  return value ? new Date(`${value}:00+05:30`).toISOString() : undefined;
}

export function formatIst(iso?: string): string {
  return iso
    ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "—";
}

/** Where something with a start and end is right now. */
export function runState(item: { isActive: boolean; startsAt?: string; endsAt?: string }): { label: string; pill: string } {
  const now = Date.now();
  if (!item.isActive) return { label: "Off", pill: "pill-inactive" };
  if (item.endsAt && new Date(item.endsAt).getTime() <= now) return { label: "Ended", pill: "pill-inactive" };
  if (item.startsAt && new Date(item.startsAt).getTime() > now) return { label: "Scheduled", pill: "pill-warning" };
  return { label: "Live", pill: "pill-active" };
}
