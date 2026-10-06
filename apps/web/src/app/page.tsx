import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 p-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">OpsInsight</h1>
        <p className="text-muted-foreground">
          AI operations assistant for sales and inventory data. Phase P0: project foundation.
        </p>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        <li>
          <Link className="underline underline-offset-4" href="/health">
            API health check
          </Link>{" "}
          (proxied through this origin to the NestJS API)
        </li>
        <li>
          <a className="underline underline-offset-4" href="http://localhost:4000/docs">
            OpenAPI docs
          </a>{" "}
          (development only)
        </li>
      </ul>
    </main>
  );
}
