import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { MessageCircle } from "lucide-react";
import { useState } from "react";

export default function CollaboratorDiscussion({ bookId, pageId }: { bookId: number; pageId: number | null }) {
  const utils = trpc.useUtils();
  const [comment, setComment] = useState("");
  const { data: comments = [] } = trpc.collaboration.listCollaboratorComments.useQuery({ bookId, pageId: pageId ?? 1 }, { enabled: Boolean(pageId) });
  const add = trpc.collaboration.addCollaboratorComment.useMutation({ onSuccess: () => { setComment(""); utils.collaboration.listCollaboratorComments.invalidate({ bookId, pageId: pageId ?? 1 }); utils.collaboration.listBookActivity.invalidate({ bookId }); } });
  if (!pageId) return null;
  return <section className="mt-5 rounded-[1.5rem] border border-[#E5D5C2] bg-[#FFF9F2] p-4"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#F3E1E4] text-[#A95860]"><MessageCircle className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#634938]">Page discussion</p><p className="text-xs text-[#8A725F]">Share a focused note with everyone working on this page.</p></div></div><div className="mt-4 space-y-2">{comments.length ? comments.map(item => <div key={item.id} className="rounded-xl border border-[#E8D9C9] bg-white p-3"><p className="text-xs font-semibold text-[#A95860]">{item.authorName}</p><p className="mt-1 text-sm leading-5 text-[#654B3B]">{item.comment}</p></div>) : <p className="rounded-xl bg-white/70 p-3 text-xs text-[#806C5D]">No collaborator notes on this page yet.</p>}</div><Textarea value={comment} onChange={event => setComment(event.target.value)} maxLength={500} placeholder="Leave a note about this page…" className="mt-3 min-h-20 rounded-xl border-[#E4D2BE] bg-white" /><div className="mt-2 flex justify-end"><Button size="sm" onClick={() => comment.trim() && add.mutate({ bookId, pageId, comment: comment.trim() })} disabled={!comment.trim() || add.isPending} className="rounded-full bg-[#A95860] hover:bg-[#914750]">{add.isPending ? "Sharing…" : "Add note"}</Button></div></section>;
}
