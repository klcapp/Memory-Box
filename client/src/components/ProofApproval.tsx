import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { CheckCircle2, FileCheck2, Loader2, ShieldCheck } from "lucide-react";
import { useState } from "react";

export default function ProofApproval({ bookId }: { bookId: number }) {
  const utils = trpc.useUtils();
  const { data: proof } = trpc.collaboration.getProofApproval.useQuery({ bookId });
  const [dataUri, setDataUri] = useState<string | null>(null);
  const generate = trpc.collaboration.generateWatermarkedProof.useMutation({ onSuccess: result => { setDataUri(result.proofDataUri); utils.collaboration.getProofApproval.invalidate({ bookId }); } });
  const approve = trpc.collaboration.approveWatermarkedProof.useMutation({ onSuccess: () => utils.collaboration.getProofApproval.invalidate({ bookId }) });
  const approved = Boolean(proof?.approvedAt);
  return <section className="mt-5 rounded-[1.5rem] border border-[#D9E4D3] bg-[#F7FBF4] p-4"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#DDECD8] text-[#587355]"><FileCheck2 className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#496148]">Owner proof approval</p><p className="text-xs text-[#6E806D]">Generate a watermarked PDF before final print sign-off.</p></div></div>{approved ? <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#E0EDD9] p-3 text-xs font-semibold text-[#496148]"><CheckCircle2 className="h-4 w-4" />Proof version {proof?.proofVersion} approved for print review.</div> : <div className="mt-4 flex flex-wrap gap-2"><Button onClick={() => generate.mutate({ bookId })} disabled={generate.isPending} variant="outline" className="rounded-full border-[#B6CBAF] text-[#587355]">{generate.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-1 h-4 w-4" />}{dataUri ? "Regenerate proof" : "Generate watermarked PDF"}</Button><Button onClick={() => approve.mutate({ bookId })} disabled={!proof || approve.isPending} className="rounded-full bg-[#6E8A69] hover:bg-[#587353]">Approve proof</Button></div>}{dataUri ? <iframe title="Watermarked owner proof" src={dataUri} className="mt-4 h-48 w-full rounded-xl border border-[#D5E2CF] bg-white" /> : null}<p className="mt-3 text-xs leading-5 text-[#738171]">The proof lists saved page structure and carries a permanent owner-proof watermark. It never exposes private source images.</p></section>;
}
