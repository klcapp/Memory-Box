import { blockResolutionWarning, type AssetSize, type EditorBlock } from "@/components/PageEditor";
import { ChevronLeft, ChevronRight, ImageIcon, PencilLine, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import type { PrintSize } from "@shared/printResolution";

export type ReaderPage = { id: number; pageNumber: number; layout: string; content: string };
type Made = { blocks: EditorBlock[]; placement: string; slots: Array<{ kind: string; shape: string }> };

export function readMadePage(page: ReaderPage): Made {
  try {
    const parsed = JSON.parse(page.content) as { blocks?: EditorBlock[]; placement?: string; made?: { slots?: Made["slots"] } };
    return { blocks: parsed.blocks ?? [], placement: parsed.placement ?? page.layout, slots: parsed.made?.slots ?? [] };
  } catch {
    return { blocks: [], placement: page.layout, slots: [] };
  }
}

export function pageWords(page: ReaderPage) {
  return readMadePage(page).blocks.filter(block => block.kind === "text").map(block => block.content).join("\n\n");
}

/** The page's content with its first text block set to `text` (other blocks untouched). */
export function withPageWords(page: ReaderPage, text: string) {
  let parsed: Record<string, unknown> & { blocks?: EditorBlock[] };
  try { parsed = JSON.parse(page.content); } catch { parsed = { placement: page.layout }; }
  const blocks = [...(parsed.blocks ?? [])];
  const index = blocks.findIndex(block => block.kind === "text");
  if (index >= 0) blocks[index] = { ...blocks[index], content: text };
  else blocks.push({ id: `words-${page.id}`, kind: "text", label: "Words", content: text });
  return JSON.stringify({ ...parsed, blocks });
}

const shapeClass: Record<string, string> = { wide: "aspect-[4/3]", tall: "aspect-[3/4]", square: "aspect-square" };
const fills = ["bg-[#D8ECFF]", "bg-[#FFE7A3]", "bg-[#CFEBDD]", "bg-[#FFD3DF]"];

function Picture({ block, shape, index, warning, empty }: { block: EditorBlock; shape: string; index: number; warning: ReturnType<typeof blockResolutionWarning>; empty: boolean }) {
  return <figure className={`relative flex ${shapeClass[shape] ?? "aspect-square"} max-h-full min-h-0 w-full flex-col items-center justify-center rounded-2xl p-3 text-center ${empty ? "border-2 border-dashed border-[#1F2A5C]/30 bg-white" : fills[index % fills.length]}`}>
    <ImageIcon className="h-6 w-6 text-[#1F2A5C]/60" aria-hidden="true" />
    <figcaption className="mt-1 line-clamp-2 break-all text-xs font-semibold text-[#1F2A5C]/80">{block.label}</figcaption>
    {warning ? <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${warning.level === "blurry" ? "bg-[#F6E1E1] text-[#7A2E2E]" : "bg-[#FBEFD5] text-[#6B4A12]"}`} title={warning.fix}>{warning.summary}</span> : null}
  </figure>;
}

function PageFace({ page, assets, printSize, occasion }: { page: ReaderPage; assets: AssetSize[]; printSize: PrintSize; occasion: boolean }) {
  const made = readMadePage(page);
  const images = made.blocks.filter(block => block.kind === "image");
  const words = made.blocks.filter(block => block.kind === "text").map(block => block.content).join("\n\n");
  const pictures = images.map((block, index) => <Picture key={block.id} block={block} index={index + page.pageNumber} shape={made.slots[index]?.shape ?? "square"} empty={!block.assetId && !occasion} warning={occasion ? null : blockResolutionWarning(block, assets, printSize, made.placement)} />);
  const text = <p className="whitespace-pre-line font-story text-[clamp(1rem,2.1vw,1.35rem)] leading-snug text-[#1F2A5C]">{words}</p>;
  if (made.placement === "story spread") return <div className="grid h-full grid-cols-2 items-center gap-5">{<div className="flex h-full items-center">{pictures}</div>}<div>{text}</div></div>;
  return <div className="flex h-full flex-col gap-4"><div className={`grid min-h-0 flex-1 items-center gap-3 ${images.length >= 3 ? "grid-cols-3" : images.length === 2 ? "grid-cols-2" : "grid-cols-1 justify-items-center [&>figure]:max-w-[60%]"}`}>{pictures}</div>{text}</div>;
}

export default function BookReader({ pages, assets, printSize, occasion, aiAvailable, onSaveWords, onRewrite, busyPageId, startAt = 0 }: { pages: ReaderPage[]; assets: AssetSize[]; printSize: PrintSize; occasion: boolean; aiAvailable: boolean; onSaveWords: (page: ReaderPage, text: string) => Promise<boolean>; onRewrite: (page: ReaderPage) => Promise<void>; busyPageId: number | null; startAt?: number }) {
  const [index, setIndex] = useState(startAt);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  useEffect(() => { if (index > pages.length - 1) setIndex(Math.max(0, pages.length - 1)); }, [index, pages.length]);
  useEffect(() => { setIndex(startAt); }, [startAt]);
  const page = pages[index];
  if (!page) return null;
  const busy = busyPageId === page.id;
  const go = (next: number) => { setEditing(false); setIndex(Math.min(Math.max(next, 0), pages.length - 1)); };
  return <section aria-label="Your book">
    <div className="relative rounded-[28px] bg-[#1F2A5C] p-3 sm:p-5">
      <div className="aspect-[1.414] overflow-hidden rounded-[18px] bg-[#FFFDF7] p-[5%] shadow-[inset_14px_0_18px_-14px_rgba(31,42,92,.35)]" aria-live="polite">
        <PageFace page={page} assets={assets} printSize={printSize} occasion={occasion} />
      </div>
      <div className="mt-3 flex items-center justify-between text-white">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous page" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
        <p className="font-story text-lg">Page {page.pageNumber} of {pages.length}</p>
        <button type="button" onClick={() => go(index + 1)} disabled={index >= pages.length - 1} aria-label="Next page" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
      </div>
    </div>
    {editing ? <div className="mt-4 rounded-2xl border-2 border-[#1F2A5C]/15 bg-white p-4">
      <label htmlFor="page-words" className="text-sm font-semibold text-[#1F2A5C]">Words on page {page.pageNumber}</label>
      <textarea id="page-words" value={draft} maxLength={600} onChange={event => setDraft(event.target.value)} className="mt-2 min-h-28 w-full rounded-xl border-2 border-[#1F2A5C]/20 p-3 font-story text-lg text-[#1F2A5C] outline-none focus:border-[#1F2A5C]" />
      <div className="mt-3 flex gap-3"><button type="button" disabled={busy || !draft.trim()} onClick={async () => { if (await onSaveWords(page, draft.trim())) setEditing(false); }} className="rounded-full bg-[#1F2A5C] px-5 py-2 font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save the words"}</button><button type="button" onClick={() => setEditing(false)} className="rounded-full px-4 py-2 font-semibold text-[#1F2A5C] hover:bg-[#1F2A5C]/5">Cancel</button></div>
    </div> : <div className="mt-4 flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => { setDraft(pageWords(page)); setEditing(true); }} className="inline-flex items-center gap-2 rounded-full border-2 border-[#1F2A5C] px-4 py-2 font-semibold text-[#1F2A5C] hover:bg-[#1F2A5C] hover:text-white"><PencilLine className="h-4 w-4" />Change the words</button>
      {aiAvailable ? <button type="button" disabled={busy} onClick={() => onRewrite(page)} className="inline-flex items-center gap-2 rounded-full bg-[#FFC83D] px-4 py-2 font-semibold text-[#1F2A5C] hover:bg-[#FFD566] disabled:opacity-60"><Sparkles className="h-4 w-4" />{busy ? "Writing…" : "Write this page again"}</button> : null}
    </div>}
    <ol className="mt-5 flex gap-2 overflow-x-auto pb-2" aria-label="All pages">
      {pages.map((item, position) => <li key={item.id}><button type="button" onClick={() => go(position)} aria-current={position === index ? "page" : undefined} className={`h-10 min-w-10 rounded-xl px-2 font-story font-semibold ${position === index ? "bg-[#1F2A5C] text-white" : "bg-[#D8ECFF] text-[#1F2A5C] hover:bg-[#C3E0FF]"}`}>{item.pageNumber}</button></li>)}
    </ol>
  </section>;
}
