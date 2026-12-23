import { Skeleton } from "@/components/ui/display";
export default function Loading() {
  return <div role="status" aria-label="Loading"><Skeleton className="mb-7 h-10 w-56" /><div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="mt-6 h-64" /></div>;
}
