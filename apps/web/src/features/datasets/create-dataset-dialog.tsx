"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { createDatasetRequestSchema, type CreateDatasetRequest } from "@opsinsight/shared";
import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isApiError } from "@/lib/api";

type CreateDatasetDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CreateDatasetRequest) => Promise<void>;
};

export function CreateDatasetDialog({ open, onOpenChange, onSubmit }: CreateDatasetDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateDatasetRequest>({
    resolver: zodResolver(createDatasetRequestSchema),
    defaultValues: { name: "" },
  });

  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      reset({ name: "" });
      setError(null);
    } else if (!open && node.open) {
      node.close();
    }
  }, [open, reset]);

  if (!open) {
    return (
      <dialog
        ref={dialogRef}
        className="fixed inset-0 z-50 m-auto w-[min(100%-2rem,24rem)] rounded-xl border border-border bg-background p-0 shadow-lg backdrop:bg-black/40"
        onClose={() => onOpenChange(false)}
      />
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 m-auto w-[min(100%-2rem,24rem)] rounded-xl border border-border bg-background p-0 shadow-lg open:flex open:flex-col backdrop:bg-black/40"
      onClose={() => onOpenChange(false)}
      onClick={(event) => {
        if (event.target === dialogRef.current) onOpenChange(false);
      }}
    >
      <form
        className="space-y-4 p-4"
        onSubmit={handleSubmit(async (values) => {
          setError(null);
          try {
            await onSubmit(values);
            onOpenChange(false);
          } catch (err) {
            setError(isApiError(err) ? err.message : "Could not create dataset");
          }
        })}
      >
        <div className="space-y-1">
          <h2 id={titleId} className="text-base font-semibold">
            New dataset
          </h2>
          <p className="text-sm text-muted-foreground">
            Creates an empty CSV dataset in IMPORTING status.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="dataset-name">Name</Label>
          <Input id="dataset-name" autoFocus {...register("name")} />
          {errors.name ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.name.message}
            </p>
          ) : null}
        </div>
        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating…" : "Create"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
