import clsx from "clsx";
import { CircleAlert, CircleCheck, Info } from "lucide-react";

const styles = {
  error: { box: "border-danger/30 bg-danger-soft text-danger", Icon: CircleAlert },
  success: { box: "border-best/30 bg-best-soft text-best", Icon: CircleCheck },
  info: { box: "border-brand/30 bg-brand-soft text-brand-strong", Icon: Info },
} as const;

export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: keyof typeof styles;
  children: React.ReactNode;
  className?: string;
}) {
  const { box, Icon } = styles[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={clsx("flex gap-2.5 rounded-xl border px-3.5 py-3 text-sm", box, className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 font-medium">{children}</div>
    </div>
  );
}
