"use client";
export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <div className="max-w-lg rounded-2xl border border-warning/25 bg-white p-8">
        <h1 className="text-xl font-semibold">Workspace unavailable</h1>
        <p className="mt-3 text-sm text-muted">
          The workspace could not be loaded. Try again, or contact an
          administrator if the problem continues.
        </p>
        <button
          onClick={reset}
          className="mt-5 rounded-xl bg-primary hover:bg-brand px-4 py-2 text-sm text-white"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
