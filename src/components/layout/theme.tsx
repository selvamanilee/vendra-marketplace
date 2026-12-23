"use client";
import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const subscribe = (fn: () => void) => { window.addEventListener("themechange", fn); return () => window.removeEventListener("themechange", fn); };
const current = () => document.documentElement.dataset.theme ?? "light";

/** Runs before first paint, so there is no flash of the wrong theme. */
export const themeScript = `(function(){try{var t=localStorage.getItem("theme");document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}})()`;

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, current, () => "light");
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button type="button" aria-label={`Use ${next} theme`} title={`Use ${next} theme`} className="grid size-11 place-items-center rounded-lg hover:bg-sunken"
      onClick={() => { document.documentElement.dataset.theme = next; try { localStorage.setItem("theme", next); } catch {} window.dispatchEvent(new Event("themechange")); }}>
      {theme === "dark" ? <Sun aria-hidden className="size-5" /> : <Moon aria-hidden className="size-5" />}
    </button>
  );
}
