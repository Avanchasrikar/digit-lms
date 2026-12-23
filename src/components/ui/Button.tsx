import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "accent" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-[#0B6FA4] text-white hover:bg-[#095B87] active:bg-[#074A6E] shadow-sm disabled:bg-slate-300",
      secondary:
        "bg-[#0F2740] text-white hover:bg-[#193859] shadow-sm disabled:bg-slate-300",
      accent:
        "bg-[#F7941D] text-[#0F2740] font-semibold hover:bg-[#E58412] shadow-sm disabled:bg-slate-200",
      outline:
        "border border-slate-300 bg-white text-[#0F2740] hover:bg-slate-50 hover:border-[#29ABE2]",
      danger:
        "bg-red-600 text-white hover:bg-red-700 shadow-sm disabled:bg-slate-300",
      ghost:
        "text-[#0F2740] hover:bg-slate-100",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "px-3 py-1.5 text-sm rounded-lg",
      md: "px-4 py-2.5 text-sm rounded-lg",
      lg: "px-5 py-3 text-base rounded-xl",
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
