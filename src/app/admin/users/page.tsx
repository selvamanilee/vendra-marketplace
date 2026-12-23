import type { Metadata } from "next";
import Link from "next/link";
import { SearchForm } from "@/components/admin/search-form";
import { Badge, Empty, FilterTabs, PageHeader, Pagination, Status, Table } from "@/components/ui/display";
import { ROLE_LABELS } from "@/config/labels";
import { Role } from "@/generated/prisma/enums";
import { formatDate, timeAgo } from "@/lib/format";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { searchUsers } from "@/modules/identity/service";
export const metadata: Metadata = { title: "People" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/users", "admin:users"), await first(searchParams)];
  const role = oneOf(sp.role, Role);
  const list = await searchUsers(actor, { ...pageSchema.parse(sp), q: sp.q, role });
  return (
    <>
      <PageHeader title="People"><SearchForm base="/admin/users" value={sp.q} label="Name, email or ID" hidden={{ role }} /></PageHeader>
      <FilterTabs base="/admin/users" param="role" current={role} params={{ q: sp.q }} options={[{ value: "", label: "All" }, ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label: `${label}s` }))]} />
      {list.items.length ? <Table label="People" head={["Name", "Roles", "Status", "Joined", "Last sign-in"]}>{list.items.map((u) => <tr key={u.id}><td><Link href={`/admin/users/${u.id}`} className="font-medium text-link hover:underline">{u.name}</Link><span className="block text-[0.95rem] break-all text-muted">{u.email}</span></td><td><span className="flex flex-wrap gap-1">{u.roles.map((r) => <Badge key={r}>{ROLE_LABELS[r]}</Badge>)}</span></td><td><Status value={u.status} /></td><td className="whitespace-nowrap">{formatDate(u.createdAt)}</td><td className="whitespace-nowrap">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "Never"}</td></tr>)}</Table> : <Empty title="No one matches">Try part of a name or email address.</Empty>}
      <Pagination page={list.page} pages={list.pages} base="/admin/users" params={{ q: sp.q, role }} />
    </>
  );
}
