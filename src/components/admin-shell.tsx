import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Version2Brand } from "./version2-brand";

export function AdminShell({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background">
      <header className="bg-sidebar text-white">
        <div className="mx-auto flex min-h-[73px] max-w-6xl items-center justify-between gap-4 px-5">
          <Version2Brand />
          <Link href="/" className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-sidebar-text hover:bg-sidebar-hover hover:text-white">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Checklists
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-6xl p-5 md:p-8">
        <h1 className="page-title">{title}</h1>
        <p className="mt-2 text-sm text-muted">{description}</p>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
