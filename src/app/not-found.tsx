import { LinkButton } from "@/components/ui/button";
export default function NotFound() {
  return <div className="wrap max-w-xl py-20"><h1 className="text-4xl">We could not find that page</h1><p className="mt-3 text-lg text-muted">The item may have been sold or removed, or the address may be mistyped.</p><div className="mt-7 flex flex-wrap gap-3"><LinkButton href="/search">Browse listings</LinkButton><LinkButton href="/" variant="secondary">Go home</LinkButton></div></div>;
}
