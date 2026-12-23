"use client";
import { Button, LinkButton } from "@/components/ui/button";
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="wrap max-w-xl py-20" role="alert"><h1 className="text-4xl">This page did not load</h1><p className="mt-3 text-lg text-muted">The problem is on our side. Try again. If it keeps happening, tell support{error.digest && <> and mention code <strong className="text-ink">{error.digest}</strong></>}.</p><div className="mt-7 flex flex-wrap gap-3"><Button onClick={reset}>Try again</Button><LinkButton href="/" variant="secondary">Go home</LinkButton></div></div>;
}
