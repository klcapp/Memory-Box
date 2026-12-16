import PageEditor, { type EditorBlock, type PageTemplate } from "@/components/PageEditor";
import BookActivityFeed from "@/components/BookActivityFeed";
import CollaboratorDiscussion from "@/components/CollaboratorDiscussion";
import PrintReadinessChecklist from "@/components/PrintReadinessChecklist";
import ProofApproval from "@/components/ProofApproval";
import ProofVersionComparison from "@/components/ProofVersionComparison";
import PrintHandoffTracker from "@/components/PrintHandoffTracker";
import ReviewAssignments from "@/components/ReviewAssignments";
import LightweightCursorLayer, { type LightweightCursor } from "@/components/LightweightCursorLayer";
import PresenceBar from "@/components/PresenceBar";
import RevisionHistoryPanel from "@/components/RevisionHistoryPanel";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, Eye, PencilLine, Plus, UsersRound } from "lucide-react";
import { PointerEvent, useEffect, useMemo, useState } from "react";
import { useLocation, useRoute } from "wouter";

const layouts: PageTemplate[] = ["two-up", "full image", "story spread", "collage", "comic", "freeform"];

export default function SharedBookWorkspace() {
  const [, params] = useRoute("/shared/:bookId");
  const bookId = Number(params?.bookId);
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { data: details, isLoading: detailsLoading } = trpc.collaboration.sharedBookDetails.useQuery({ bookId }, { enabled: Number.isInteger(bookId) && bookId > 0 });
  const { data: pages = [] } = trpc.collaboration.listPages.useQuery({ bookId }, { enabled: Boolean(details) });
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const [blocks, setBlocks] = useState<EditorBlock[]>([]);
  const [layout, setLayout] = useState<PageTemplate>("two-up");
  const [cursor, setCursor] = useState<{ x: number; y: number }>({ x: 500, y: 500 });
  const [activeCursors, setActiveCursors] = useState<LightweightCursor[]>([]);
  const { data: activity = [] } = trpc.collaboration.listBookActivity.useQuery({ bookId }, { enabled: Boolean(details), refetchInterval: 15_000 });
  const selected = pages.find(page => page.id === selectedPageId) ?? pages[0];
  useEffect(() => { if (!selected) return; setSelectedPageId(selected.id); try { const content = JSON.parse(selected.content) as { blocks?: EditorBlock[]; placement?: PageTemplate }; setBlocks(content.blocks ?? []); setLayout(content.placement && layouts.includes(content.placement) ? content.placement : selected.layout as PageTemplate); } catch { setBlocks([]); setLayout(selected.layout as PageTemplate); } }, [selected?.id, selected?.content, selected?.layout]);
  const update = trpc.books.updatePage.useMutation({ onSuccess: () => utils.collaboration.listPages.invalidate({ bookId }) });
  const add = trpc.books.addPage.useMutation({ onSuccess: () => utils.collaboration.listPages.invalidate({ bookId }) });
  const isEditor = details?.role === "owner" || details?.role === "editor";
  const isOwner = details?.role === "owner";
  const refreshPage = () => { utils.collaboration.listPages.invalidate({ bookId }); };
  const activitySummary = useMemo(() => activity.slice(0, 8).map(item => item.message), [activity]);
  const trackCursor = (event: PointerEvent<HTMLDivElement>) => { const box = event.currentTarget.getBoundingClientRect(); if (!box.width || !box.height) return; setCursor({ x: Math.round(Math.min(1000, Math.max(0, ((event.clientX - box.left) / box.width) * 1000))), y: Math.round(Math.min(1000, Math.max(0, ((event.clientY - box.top) / box.height) * 1000))) }); };
  const save = async () => { const content = JSON.stringify({ blocks, placement: layout }); if (selected) await update.mutateAsync({ bookId, pageId: selected.id, layout, content }); else { const created = await add.mutateAsync({ bookId, layout, content }); setSelectedPageId(created.pageId); } };
  const newPage = () => { setSelectedPageId(null); setBlocks([]); setLayout("freeform"); };
  if (detailsLoading) return <div className="grid min-h-screen place-items-center bg-[#FBF6ED] text-[#806C5D]">Opening shared workspace…</div>;
  if (!details) return <div className="grid min-h-screen place-items-center bg-[#FBF6ED] p-6"><div className="rounded-[1.8rem] bg-white p-9 text-center soft-shadow"><UsersRound className="mx-auto h-8 w-8 text-[#6E8A69]" /><h1 className="mt-4 font-display text-3xl text-[#54382A]">This shared book is unavailable.</h1><Button onClick={() => setLocation("/collaborations")} className="mt-6 rounded-full bg-[#6E8A69]">Back to shared books</Button></div></div>;
  return <div className="min-h-screen bg-[#FBF6ED]"><header className="border-b border-[#EADBC9]"><div className="container flex h-20 items-center justify-between gap-3"><button onClick={() => setLocation("/collaborations")} className="flex items-center gap-2 text-sm font-semibold text-[#6F5444]"><ArrowLeft className="h-4 w-4" />Shared books</button><div className="text-center"><p className="font-display text-xl text-[#54382A]">{details.title}</p><p className="text-xs capitalize text-[#748171]">{details.role} collaborator</p></div><span className="inline-flex items-center gap-1 rounded-full bg-[#E8EFE2] px-3 py-1.5 text-xs font-semibold text-[#587355]">{isEditor ? <PencilLine className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{isEditor ? "Can edit" : "View only"}</span></div></header><main className="container grid gap-6 py-8 lg:grid-cols-[230px_minmax(0,1fr)_280px]"><aside className="rounded-[1.5rem] border border-[#E5D5C2] bg-[#FFF9F2] p-4"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#A95860]">Book pages</p><div className="mt-4 space-y-2">{pages.map(page => <button key={page.id} onClick={() => setSelectedPageId(page.id)} className={`w-full rounded-xl border p-3 text-left ${selected?.id === page.id ? "border-[#A95860] bg-[#FFF0F1]" : "border-[#E7D8C7] bg-white"}`}><p className="text-sm font-semibold text-[#614736]">Page {page.pageNumber}</p><p className="mt-1 text-xs capitalize text-[#8B7463]">{page.layout}</p></button>)}</div>{isEditor ? <Button onClick={newPage} variant="outline" className="mt-4 w-full rounded-full border-[#D8BA9F]"><Plus className="mr-1 h-4 w-4" />New page</Button> : null}</aside><section><PresenceBar bookId={bookId} pageId={selected?.id ?? null} cursor={cursor} onPresence={setActiveCursors} onJumpToPage={setSelectedPageId} /><div onPointerMove={trackCursor} className="relative">{isEditor ? <><LightweightCursorLayer cursors={activeCursors} /><PageEditor blocks={blocks} onChange={setBlocks} template={layout} onTemplateChange={setLayout} reusableTemplates={[]} onApplyReusable={() => undefined} onSaveReusable={() => undefined} savingReusable={false} bookType={details.bookType} pageNumber={selected?.pageNumber ?? pages.length + 1} familyComments={[]} collaborationActivity={activitySummary} /><div className="mt-5 flex justify-end"><Button onClick={save} disabled={update.isPending || add.isPending} className="rounded-full bg-[#6E8A69] hover:bg-[#587353]">{update.isPending || add.isPending ? "Saving…" : selected ? "Save page changes" : "Add page"}</Button></div></> : <div className="mt-5 rounded-[1.8rem] border border-[#E5D5C2] bg-white/70 p-7"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#6E8A69]">View-only workspace</p><h1 className="mt-2 font-display text-3xl text-[#54382A]">Review the shared layout.</h1><div className="mt-6 aspect-[1.35] rounded-2xl bg-[linear-gradient(135deg,#DDE9D7_0%,#DDE9D7_49%,#F0D7D9_50%,#F0D7D9_100%)] p-6"><p className="font-display text-3xl text-[#4F674D]">Page {selected?.pageNumber ?? 1}</p><p className="mt-3 text-sm text-[#567054]">{selected?.layout ?? "Saved layout"} layout · protected page content</p></div><p className="mt-5 text-sm leading-6 text-[#806C5D]">Viewers can inspect the saved page structure without receiving private source file links. Ask the book owner to change your role if you need to contribute.</p></div>}</div><CollaboratorDiscussion bookId={bookId} pageId={selected?.id ?? null} /><RevisionHistoryPanel bookId={bookId} pageId={selected?.id ?? null} isOwner={isOwner} onReverted={refreshPage} />{isOwner ? <><ReviewAssignments bookId={bookId} pages={pages.map(page => ({ id: page.id, pageNumber: page.pageNumber }))} /><PrintReadinessChecklist bookId={bookId} /><ProofApproval bookId={bookId} /><ProofVersionComparison bookId={bookId} /><PrintHandoffTracker bookId={bookId} /></> : null}</section><BookActivityFeed bookId={bookId} /></main></div>;
}
