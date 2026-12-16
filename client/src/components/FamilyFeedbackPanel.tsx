import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { countUnreadFeedback } from "@/lib/feedbackSummary";
import CollaboratorManager from "@/components/CollaboratorManager";
import { Bell, CheckCircle2, MessageCircleReply } from "lucide-react";
import { useEffect, useState } from "react";

export default function FamilyFeedbackPanel({ bookId }: { bookId: number }) {
  const utils = trpc.useUtils();
  const { data: comments = [] } = trpc.collaboration.listOwnerReviewComments.useQuery({ bookId });
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const markRead = trpc.collaboration.markOwnerCommentsRead.useMutation({ onSuccess: () => utils.collaboration.listOwnerReviewComments.invalidate({ bookId }) });
  const reply = trpc.collaboration.replyToReviewComment.useMutation({ onSuccess: () => utils.collaboration.listOwnerReviewComments.invalidate({ bookId }) });
  const resolve = trpc.collaboration.resolveReviewComment.useMutation({ onSuccess: () => utils.collaboration.listOwnerReviewComments.invalidate({ bookId }) });
  const unread = countUnreadFeedback(comments);
  useEffect(() => { if (unread) markRead.mutate({ bookId }); }, [bookId, unread]);
  return <div className="space-y-5"><section className="rounded-[1.5rem] border border-[#E5D5C2] bg-[#FFF9F2] p-4"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#F2DFE2] text-[#A95860]"><Bell className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#5B4031]">Family feedback</p><p className="text-xs text-[#806C5D]">Reply, resolve, and use notes with Liv.</p></div></div>{unread ? <span className="rounded-full bg-[#A95860] px-2 py-1 text-xs font-bold text-white">{unread} new</span> : null}</div><div className="mt-4 space-y-3">{comments.length ? comments.map(comment => <article key={comment.id} className={`rounded-xl border p-3 ${comment.resolvedAt ? "border-[#D8E3D3] bg-[#F2F7EF]" : "border-[#E8D9C8] bg-white"}`}><div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-[#5A4032]">Page {comment.pageNumber} · {comment.reviewerName || "Family reviewer"}</p>{comment.resolvedAt ? <span className="inline-flex items-center gap-1 text-xs text-[#5E7A5B]"><CheckCircle2 className="h-3.5 w-3.5" />Resolved</span> : null}</div><p className="mt-2 text-sm leading-6 text-[#735B4A]">{comment.comment}</p>{comment.ownerReply ? <div className="mt-3 rounded-lg bg-[#F8EEE3] p-2.5 text-sm leading-5 text-[#654B3B]"><span className="font-semibold">Your reply: </span>{comment.ownerReply}</div> : <div className="mt-3"><Textarea value={drafts[comment.id] ?? ""} onChange={event => setDrafts(previous => ({ ...previous, [comment.id]: event.target.value }))} placeholder="Reply to this family note…" className="min-h-20 rounded-lg border-[#DDC9B2] bg-[#FFFDF8] text-sm" /><Button size="sm" onClick={() => reply.mutate({ commentId: comment.id, reply: drafts[comment.id] ?? "" })} disabled={!drafts[comment.id]?.trim() || reply.isPending} className="mt-2 rounded-full bg-[#6E8A69] hover:bg-[#587353]"><MessageCircleReply className="mr-1 h-3.5 w-3.5" />Reply</Button></div>}{!comment.resolvedAt ? <Button size="sm" variant="ghost" onClick={() => resolve.mutate({ commentId: comment.id })} disabled={resolve.isPending} className="mt-2 rounded-full text-[#5C7C5A]">Mark resolved</Button> : null}</article>) : <p className="rounded-xl bg-[#F8EEE3] p-4 text-sm text-[#806C5D]">When family members comment on a shared page, their notes will appear here.</p>}</div></section><CollaboratorManager bookId={bookId} /></div>;
}
