import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getMasteryBand(percentage: number | null): {
  label: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
} {
  if (percentage === null) {
    return {
      label: "No data yet",
      colorClass: "text-slate-600",
      bgClass: "bg-slate-100",
      borderClass: "border-slate-200",
    };
  }
  if (percentage < 50) {
    return {
      label: "Needs Practice",
      colorClass: "text-red-700",
      bgClass: "bg-red-50",
      borderClass: "border-red-200",
    };
  }
  if (percentage < 75) {
    return {
      label: "Developing",
      colorClass: "text-amber-800",
      bgClass: "bg-amber-50",
      borderClass: "border-amber-200",
    };
  }
  return {
    label: "Mastered",
    colorClass: "text-emerald-700",
    bgClass: "bg-emerald-50",
    borderClass: "border-emerald-200",
  };
}
