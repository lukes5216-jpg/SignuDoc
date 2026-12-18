import type { AdmissionStatus } from "@/lib/admissions/packs";

export const statusLabels: Record<
  AdmissionStatus,
  { label: string; tone: string }
> = {
  cancelled: { label: "Cancelled", tone: "pill-neutral" },
  in_progress: { label: "Filling in", tone: "pill-warning" },
  invited: { label: "Invited", tone: "pill-accent" },
  sent_for_signing: { label: "Sent for signing", tone: "pill-success" },
};

export function formatTimestamp(seconds: number | null): string {
  if (!seconds) {
    return "";
  }

  return new Date(seconds * 1000).toLocaleString("en-ZA", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    timeZone: "Africa/Johannesburg",
    year: "numeric",
  });
}
