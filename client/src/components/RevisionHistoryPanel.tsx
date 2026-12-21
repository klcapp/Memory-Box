import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { History, RotateCcw } from "lucide-react";

export default function RevisionHistoryPanel({ bookId, pageId, isOwner, onReverted }: { bookId: number; pageId: number | null; isOwner: boolean; onReverted: () => void }) {
  const utils = trpc.useUtils();
  const { data: revisions = [] } = trpc.collaboration.listRevisionHistory.useQuery({ bookId, pageId: pageId ?? 1 }, { enabled: isOwner && Boolean(pageId) });
  const rollback = trpc.collaboration.rollbackRevision.useMutation({ onSuccess: () => { utils.collaboration.listRevisionHistory.invalidate({ bookId, pageId: pageId ?? 1 }); onReverted(); } });
  if (!isOwner || !pageId) return null;
  return <section className="mt-5 rounded-[1.5rem] border border-[#E4D5C3] bg-[#FFF9F2] p-4"><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#F1E2D3] text-[#2E4254]"><History className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#33251C]">Page change history</p><p className="text-xs text-[#6A5546]">Only you can restore a previous saved version.</p></div></div><div className="mt-4 space-y-2">{revisions.length ? revisions.map(revision => <div key={revision.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E9DCCB] bg-white p-3"><div><p className="text-sm font-medium text-[#614736]">{revision.actorName} · {revision.action}</p><p className="mt-1 text-xs text-[#6A5546]">{new Date(revision.createdAt).toLocaleString()} · {revision.layout}</p></div><Button size="sm" variant="outline" onClick={() => rollback.mutate({ bookId, revisionId: revision.id })} disabled={rollback.isPending} className="shrink-0 rounded-full border-[#D8BA9F]"><RotateCcw className="mr-1 h-3.5 w-3.5" />Restore</Button></div>) : <p className="rounded-xl bg-white/70 p-3 text-sm text-[#6A5546]">Saved changes will appear here.</p>}</div></section>;
}
