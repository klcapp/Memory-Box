import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { trpc } from "@/lib/trpc";
import { CheckCircle2, Printer } from "lucide-react";

export default function PrintReadinessChecklist({ bookId }: { bookId: number }) {
  const utils = trpc.useUtils();
  const { data } = trpc.collaboration.getPrintReadiness.useQuery({ bookId });
  const update = trpc.collaboration.updatePrintReadiness.useMutation({ onSuccess: () => utils.collaboration.getPrintReadiness.invalidate({ bookId }) });
  const pagesReviewed = Boolean(data?.pagesReviewedAt);
  const commentsResolved = Boolean(data?.commentsResolvedAt);
  const finalChecked = Boolean(data?.finalCheckedAt);
  const set = (next: { pagesReviewed?: boolean; commentsResolved?: boolean; finalChecked?: boolean }) => update.mutate({ bookId, pagesReviewed: next.pagesReviewed ?? pagesReviewed, commentsResolved: next.commentsResolved ?? commentsResolved, finalChecked: next.finalChecked ?? finalChecked });
  return <section className="mt-5 rounded-[1.5rem] border border-[#D9E4D3] bg-[#F7FBF4] p-4"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#DDECD8] text-[#587355]"><Printer className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#496148]">Ready for print</p><p className="text-xs text-[#6E806D]">Owner completion check before finalising.</p></div></div><div className="mt-4 space-y-3"><label className="flex items-start gap-2 text-sm text-[#536851]"><Checkbox checked={pagesReviewed} onCheckedChange={checked => set({ pagesReviewed: Boolean(checked) })} /><span>Every saved page has been reviewed <em className="block text-xs not-italic text-[#7C8A78]">{data?.pageCount ?? 0} page(s) in this book</em></span></label><label className="flex items-start gap-2 text-sm text-[#536851]"><Checkbox checked={commentsResolved} onCheckedChange={checked => set({ commentsResolved: Boolean(checked) })} /><span>All family comments are resolved <em className="block text-xs not-italic text-[#7C8A78]">{data?.unresolvedComments ?? 0} unresolved</em></span></label><label className="flex items-start gap-2 text-sm text-[#536851]"><Checkbox checked={finalChecked} onCheckedChange={checked => set({ finalChecked: Boolean(checked) })} disabled={!pagesReviewed || !commentsResolved} /><span>Final design and copy check completed</span></label></div>{finalChecked ? <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#E0EDD9] px-3 py-2 text-xs font-semibold text-[#496148]"><CheckCircle2 className="h-4 w-4" />This book is marked ready for print review.</div> : <Button variant="outline" className="mt-4 rounded-full border-[#B6CBAF] text-[#587355]" onClick={() => set({ finalChecked: true })} disabled={!pagesReviewed || !commentsResolved || update.isPending}>Confirm ready for print</Button>}</section>;
}
