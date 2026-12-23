"use client";
import { Flag, Share2 } from "lucide-react";
import { useEffect } from "react";
import { FormButton } from "@/components/ui/action";
import { Button } from "@/components/ui/button";
import { Select, TextArea } from "@/components/ui/form";
import { toast } from "@/components/ui/toast";
import { REASON_LABELS, toOptions } from "@/config/labels";
import { api } from "@/lib/api-client";

export function RecordView({ listingId }: { listingId: string }) {
  useEffect(() => { api("POST", `/listings/${listingId}/view`).catch(() => {}); }, [listingId]);
  return null;
}

export function ShareButton({ title }: { title: string }) {
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title, url: location.href });
      else { await navigator.clipboard.writeText(location.href); toast("Link copied"); }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast("Your browser could not share this. Copy the address instead.", "bad");
    }
  }
  return <Button variant="secondary" onClick={share}><Share2 aria-hidden className="size-4" />Share</Button>;
}

export function ReportButton({ target, targetId, what }: { target: "LISTING" | "USER" | "MESSAGE" | "REVIEW"; targetId: string; what: string }) {
  return (
    <FormButton title={`Report this ${what}`} trigger={<><Flag aria-hidden className="size-4" />Report</>} label={`Report this ${what}`} variant="quiet" size="sm" path="/reports" extra={{ target, targetId }} submit="Send report" success="Report sent. Thank you.">
      <Select name="reason" label="What is wrong?" placeholder="Choose a reason" options={toOptions(REASON_LABELS)} />
      <TextArea name="details" label="Details" optional maxLength={1000} hint="The other person is not told who reported them." />
    </FormButton>
  );
}
