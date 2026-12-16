import { Button } from "@/components/ui/button";
import { GripVertical, LayoutPanelTop, Plus } from "lucide-react";
import { DragEvent } from "react";

export type SavedBookPage = { id: number; pageNumber: number; layout: string; content: string };

export function reorderThumbnailPages(pages: SavedBookPage[], sourceId: number, targetId: number) {
  const from = pages.findIndex(page => page.id === sourceId);
  const to = pages.findIndex(page => page.id === targetId);
  if (from < 0 || to < 0 || from === to) return pages;
  const next = [...pages];
  const [moving] = next.splice(from, 1);
  next.splice(to, 0, moving);
  return next.map((page, index) => ({ ...page, pageNumber: index + 1 }));
}

export default function PageThumbnailSidebar({ pages, onReorder, onSaveCurrent, saving, selectedPageId, onSelectPage }: { pages: SavedBookPage[]; onReorder: (pages: SavedBookPage[]) => void; onSaveCurrent: () => void; saving: boolean; selectedPageId: number | null; onSelectPage: (page: SavedBookPage) => void }) {
  const dragStart = (event: DragEvent<HTMLDivElement>, pageId: number) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", String(pageId)); };
  const drop = (event: DragEvent<HTMLDivElement>, pageId: number) => { event.preventDefault(); const sourceId = Number(event.dataTransfer.getData("text/plain")); if (sourceId) onReorder(reorderThumbnailPages(pages, sourceId, pageId)); };
  return <aside className="rounded-[1.5rem] border border-[#E5D5C2] bg-[#FFF9F2] p-4"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#A95860]">Book pages</p><p className="mt-1 text-sm text-[#806C5D]">Select a page to edit; drag to reorder.</p></div><span className="grid h-8 w-8 place-items-center rounded-full bg-[#E8EFE2] text-sm font-bold text-[#567254]">{pages.length}</span></div><div className="mt-4 flex gap-3 overflow-x-auto pb-2 lg:flex-col lg:overflow-y-auto lg:pb-0">{pages.length ? pages.map(page => <div key={page.id} draggable onDragStart={event => dragStart(event, page.id)} onDragOver={event => event.preventDefault()} onDrop={event => drop(event, page.id)} className={`relative min-w-28 cursor-grab rounded-xl border p-2 shadow-sm active:cursor-grabbing lg:min-w-0 ${selectedPageId === page.id ? "border-[#A95860] bg-[#FFF1F2] ring-2 ring-[#F2D7D9]" : "border-[#E2D2BF] bg-white"}`}><GripVertical className="absolute right-1 top-1 h-4 w-4 text-[#B79479]" /><button type="button" onClick={() => onSelectPage(page)} className="block w-full text-left"><div className={`aspect-[1.35] rounded-lg p-3 ${page.layout === "comic" ? "bg-[#F0D7D9]" : page.layout === "collage" ? "bg-[#DDE9D7]" : "bg-[#E8D0B4]"}`}><div className="grid h-full grid-cols-2 gap-1"><span className="rounded bg-white/60" /><span className="rounded bg-white/40" /><span className="col-span-2 rounded bg-white/30" /></div></div><p className="mt-2 text-xs font-semibold text-[#634938]">Page {page.pageNumber}</p><p className="truncate text-[10px] capitalize text-[#8B7463]">{page.layout}</p></button></div>) : <div className="rounded-xl border border-dashed border-[#D8BDA4] px-4 py-6 text-center text-xs leading-5 text-[#8A725F]">Saved pages will appear here.</div>}</div><Button type="button" onClick={onSaveCurrent} disabled={saving} className="mt-4 w-full rounded-full bg-[#A95860] hover:bg-[#8F4D55]">{saving ? "Saving page…" : selectedPageId ? "Update selected page" : "Save current page"}<Plus className="ml-1 h-4 w-4" /></Button><p className="mt-3 flex items-start gap-1 text-xs leading-5 text-[#826B5A]"><LayoutPanelTop className="mt-0.5 h-3.5 w-3.5 shrink-0" />Select a commented page to let Liv use its actual family feedback.</p></aside>;
}
