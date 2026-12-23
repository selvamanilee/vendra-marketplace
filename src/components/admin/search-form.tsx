import { Button } from "@/components/ui/button";
/** Plain GET form: works without JavaScript and keeps the query in the URL. */
export const SearchForm = ({ base, value, label, name = "q", hidden = {} }: { base: string; value?: string; label: string; name?: string; hidden?: Record<string, string | undefined> }) => (
  <form action={base} role="search" className="flex w-full items-end gap-2 sm:w-auto">{Object.entries(hidden).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}<label className="grid min-w-0 flex-1 gap-1"><span className="text-[0.95rem] text-muted">{label}</span><input type="search" name={name} defaultValue={value} className="control sm:w-64" /></label><Button type="submit" variant="secondary">Search</Button></form>
);
