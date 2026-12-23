"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

const decode = (key: string) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Turns push on for this browser only. Hidden where the browser or the server does not support it. */
export function PushToggle({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<"checking" | "none" | "off" | "on" | "blocked">("checking");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      if (!publicKey || !("serviceWorker" in navigator) || !("PushManager" in window)) return "none" as const;
      if (Notification.permission === "denied") return "blocked" as const;
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      return sub ? ("on" as const) : ("off" as const);
    })().then((s) => live && setState(s), () => live && setState("none"));
    return () => { live = false; };
  }, [publicKey]);
  async function toggle() {
    setBusy(true);
    try {
      if (state === "on") {
        const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
        if (sub) { await api("DELETE", "/me/push-subscriptions", { body: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
        setState("off");
      } else {
        if ((await Notification.requestPermission()) !== "granted") { setState(Notification.permission === "denied" ? "blocked" : "off"); return; }
        await navigator.serviceWorker.register("/sw.js");
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decode(publicKey!) });
        const { endpoint, keys } = sub.toJSON();
        await api("POST", "/me/push-subscriptions", { body: { endpoint, keys } });
        setState("on");
        toast("Notifications are on for this device");
      }
    } catch (e) { toast((e as Error).message || "Your browser did not allow notifications.", "bad"); } finally { setBusy(false); }
  }
  if (state === "checking") return null;
  if (state === "none") return <p className="text-muted">Push notifications are not available in this browser.</p>;
  if (state === "blocked") return <p className="text-muted">You blocked notifications for this site. Allow them in your browser settings to turn them on.</p>;
  return <Button variant="secondary" busy={busy} onClick={toggle}>{state === "on" ? "Turn off on this device" : "Turn on for this device"}</Button>;
}
