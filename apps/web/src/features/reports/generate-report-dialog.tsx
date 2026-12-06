"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  createReportRequestSchema,
  type CreateReportRequest,
  type ReportSummary,
} from "@opsinsight/shared";
import { useEffect, useId, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isApiError } from "@/lib/api";

type GenerateReportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestedWeekStart?: string;
  reports: ReportSummary[];
  onSubmit: (values: CreateReportRequest) => Promise<void>;
};

export function GenerateReportDialog({
  open,
  onOpenChange,
  suggestedWeekStart,
  reports,
  onSubmit,
}: GenerateReportDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<CreateReportRequest>({
    resolver: zodResolver(createReportRequestSchema),
    defaultValues: { weekStart: suggestedWeekStart, regenerate: false },
  });

  const weekStart = useWatch({ control, name: "weekStart" });
  const regenerate = useWatch({ control, name: "regenerate" });
  const hasDoneForWeek = Boolean(
    weekStart &&
    reports.some((report) => report.weekStart === weekStart && report.status === "DONE"),
  );

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    if (open) {
      reset({ weekStart: suggestedWeekStart, regenerate: false });
      if (typeof node.showModal === "function" && !node.open) {
        node.showModal();
      }
      titleRef.current?.focus();
    } else if (typeof node.close === "function" && node.open) {
      node.close();
    }
  }, [open, reset, suggestedWeekStart]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      open
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 m-auto flex w-[min(100%-2rem,28rem)] flex-col rounded-xl border border-border bg-background p-0 shadow-lg backdrop:bg-black/40"
      onClose={() => onOpenChange(false)}
      onClick={(event) => {
        if (event.target === dialogRef.current) onOpenChange(false);
      }}
    >
      <form
        className="space-y-4 p-4"
        onSubmit={handleSubmit(async (values) => {
          try {
            await onSubmit(values);
            onOpenChange(false);
          } catch (error) {
            setError("root", {
              message: isApiError(error) ? error.message : "Could not generate report",
            });
          }
        })}
      >
        <div className="space-y-1">
          <h2
            id={titleId}
            ref={titleRef}
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            Generate report
          </h2>
          <p className="text-sm text-muted-foreground">
            {suggestedWeekStart
              ? `Suggested week of ${suggestedWeekStart}. Week start must be a Monday.`
              : "Week start must be a Monday."}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="weekStart">Week starting (Monday)</Label>
          <Input id="weekStart" type="date" {...register("weekStart")} />
          {errors.weekStart ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.weekStart.message}
            </p>
          ) : null}
        </div>

        {hasDoneForWeek ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(regenerate)}
              onChange={(event) => setValue("regenerate", event.target.checked)}
            />
            Regenerate existing DONE report for this week
          </label>
        ) : null}

        {errors.root ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.root.message}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Queuing…" : "Generate"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
