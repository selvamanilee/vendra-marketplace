import { listingGrid } from "@/components/listings/card";
import { Skeleton } from "@/components/ui/display";
export default function Loading() {
  return (
    <div className="wrap py-7" role="status" aria-label="Loading listings">
      <Skeleton className="mb-7 h-10 w-64" />
      <div className={listingGrid}>{Array.from({ length: 8 }, (_, i) => <div key={i}><Skeleton className="aspect-[4/5]" /><Skeleton className="mt-3 h-5 w-4/5" /><Skeleton className="mt-2 h-4 w-1/2" /></div>)}</div>
    </div>
  );
}
