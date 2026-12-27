import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionProps = {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
};

export function Section({ title, description, children, className }: SectionProps) {
  return (
    <section className={cn("space-y-3", className)}>
      {title || description ? (
        <div className="space-y-1">
          {title ? <h2 className="text-lg font-medium">{title}</h2> : null}
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
