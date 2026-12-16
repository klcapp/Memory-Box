import { MessageCircle, PencilLine, RefreshCcw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useMemo, useState } from "react";

export type BookActivityItem = { id: string; type: "edit" | "comment"; pageId: number; actor: string; message: string; createdAt: Date };

export function filterBookActivity(activity: BookActivityItem[], filters: { page: string; actor: string; type: string; query?: string; from?: string; to?: string }) {
  const from = filters.from ? new Date(`${filters.from}T00:00:00`) : null;
  const to = filters.to ? new Date(`${filters.to}T23:59:59.999`) : null;
  const query = filters.query?.trim().toLowerCase() ?? "";
  return activity.filter(item => (filters.page === "all" || String(item.pageId) === filters.page) && (filters.actor === "all" || item.actor === filters.actor) && (filters.type === "all" || item.type === filters.type) && (!query || `${item.actor} ${item.message} ${item.type} ${item.pageId}`.toLowerCase().includes(query)) && (!from || item.createdAt >= from) && (!to || item.createdAt <= to));
}

export default function BookActivityFeed({ bookId }: { bookId: number }) {
  const { data: activity = [] } = trpc.collaboration.listBookActivity.useQuery({ bookId }, { refetchInterval: 15_000 });
  const [page, setPage] = useState("all");
  const [actor, setActor] = useState("all");
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const pages = useMemo(() => Array.from(new Set(activity.map(item => String(item.pageId)))), [activity]);
  const actors = useMemo(() => Array.from(new Set(activity.map(item => item.actor))), [activity]);
  const filtered = filterBookActivity(activity, { page, actor, type, query, from, to });
  return <aside className="rounded-[1.5rem] border border-[#D9E4D3] bg-[#F7FBF4] p-4"><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#DDECD8] text-[#587355]"><RefreshCcw className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#496148]">Recent activity</p><p className="text-xs text-[#6E806D]">Search or filter changes across this book.</p></div></div><div className="mt-4 grid gap-2"><input aria-label="Search activity" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search edits or collaborators" className="h-9 rounded-lg border border-[#D8E4D3] bg-white px-2 text-xs text-[#536851]" /><div className="grid grid-cols-2 gap-2"><input aria-label="Activity from date" type="date" value={from} onChange={event => setFrom(event.target.value)} className="h-9 rounded-lg border border-[#D8E4D3] bg-white px-2 text-xs text-[#536851]" /><input aria-label="Activity to date" type="date" value={to} onChange={event => setTo(event.target.value)} className="h-9 rounded-lg border border-[#D8E4D3] bg-white px-2 text-xs text-[#536851]" /></div><select aria-label="Filter by page" value={page} onChange={event => setPage(event.target.value)} className="h-9 rounded-lg border border-[#D8E4D3] bg-white px-2 text-xs text-[#536851]"><option value="all">All pages</option>{pages.map(value => <option key={value} value={value}>Page {value}</option>)}</select><select aria-label="Filter by collaborator" value={actor} onChange={event => setActor(event.target.value)} className="h-9 rounded-lg border border-[#D8E4D3] bg-white px-2 text-xs text-[#536851]"><option value="all">All collaborators</option>{actors.map(value => <option key={value} value={value}>{value}</option>)}</select><select aria-label="Filter by event type" value={type} onChange={event => setType(event.target.value)} className="h-9 rounded-lg border border-[#D8E4D3] bg-white px-2 text-xs text-[#536851]"><option value="all">All activity</option><option value="edit">Edits & layouts</option><option value="comment">Comments</option></select></div><div className="mt-4 space-y-3">{filtered.length ? filtered.slice(0, 10).map(item => <div key={item.id} className="flex gap-2 rounded-xl border border-[#D8E4D3] bg-white p-3"><span className={`mt-0.5 ${item.type === "comment" ? "text-[#B46D83]" : "text-[#6E8A69]"}`}>{item.type === "comment" ? <MessageCircle className="h-4 w-4" /> : <PencilLine className="h-4 w-4" />}</span><div><p className="text-xs leading-5 text-[#536851]">{item.message}</p><p className="mt-1 text-[11px] text-[#82907E]">Page {item.pageId} · {new Date(item.createdAt).toLocaleString()}</p></div></div>) : <p className="rounded-xl bg-white/70 p-3 text-xs leading-5 text-[#738171]">No matching activity yet.</p>}</div></aside>;
}
