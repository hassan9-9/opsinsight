import { HealthPanel } from "@/features/health/health-panel";

export default function HealthPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">API health</h1>
        <p className="text-sm text-muted-foreground">
          Requests go to <code>/api/v1/health</code> on this origin and are rewritten to the API
          server, so cookies stay first-party.
        </p>
      </div>
      <HealthPanel />
    </main>
  );
}
