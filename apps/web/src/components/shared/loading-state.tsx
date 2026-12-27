type LoadingStateProps = {
  label?: string;
};

export function LoadingState({ label = "Loading…" }: LoadingStateProps) {
  return (
    <div className="flex items-center gap-3 py-8 text-sm text-muted-foreground" role="status">
      <span
        className="size-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground"
        aria-hidden
      />
      <span>{label}</span>
    </div>
  );
}
