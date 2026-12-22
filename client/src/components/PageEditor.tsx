import { Button } from "@/components/ui/button";
import { AlertTriangle, GripVertical, ImagePlus, LayoutPanelTop, Move, RotateCcw, RotateCw, Sparkles, Type } from "lucide-react";
import { DragEvent, TouchEvent, useEffect, useState } from "react";
import { useLivContext } from "@/contexts/LivContext";
import FreeformCanvas from "@/components/FreeformCanvas";
import { checkPrintResolution, type PrintSize, type ResolutionCheck } from "@shared/printResolution";

export type EditorBlock = { id: string; kind: "image" | "text"; label: string; content: string; assetId?: number; position?: { x: number; y: number; w: number; h: number } };
/** What the owner's asset summary says about an upload: never its storage key or URL. */
export type AssetSize = { id: number; fileName: string; assetKind: string; width: number | null; height: number | null };

/** Finds the upload behind an image block: by id, or for older pages by file name (newest first). */
export function findBlockAsset(block: EditorBlock, assets: AssetSize[]) {
  if (block.kind !== "image") return undefined;
  if (block.assetId) { const byId = assets.find(asset => asset.id === block.assetId); if (byId) return byId; }
  return [...assets].reverse().find(asset => asset.fileName === block.label);
}

/** Print-resolution warning for an image block, or null when it's fine or its size is unknown. */
export function blockResolutionWarning(block: EditorBlock, assets: AssetSize[], printSize: PrintSize, layout: string): ResolutionCheck | null {
  const asset = findBlockAsset(block, assets);
  if (!asset) return null;
  // Freeform images without a saved position sit at the canvas's default size (36% x 28%).
  const position = layout === "freeform" ? block.position ?? { x: 0, y: 0, w: 36, h: 28 } : undefined;
  const check = checkPrintResolution({ width: asset.width, height: asset.height, assetKind: asset.assetKind, printSize, layout, position });
  return check && check.level !== "ok" ? check : null;
}

function ResolutionBadge({ check }: { check: ResolutionCheck }) {
  const blurry = check.level === "blurry";
  return <div role="note" className={`mt-2 rounded-lg px-2.5 py-1.5 text-xs leading-5 ${blurry ? "bg-[#F6E1E1] text-[#7A2E2E]" : "bg-[#FBEFD5] text-[#6B4A12]"}`} title={`About ${check.dpi} dots per inch at this size`}><p className="flex items-center gap-1 font-semibold"><AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{check.summary}</p><p>{check.fix}</p></div>;
}
export type PageTemplate = "two-up" | "full image" | "collage" | "comic" | "story spread" | "dedication" | "freeform";

export function moveEditorBlock(blocks: EditorBlock[], movingId: string, targetId: string) {
  const from = blocks.findIndex(block => block.id === movingId);
  const to = blocks.findIndex(block => block.id === targetId);
  if (from < 0 || to < 0 || from === to) return blocks;
  const next = [...blocks];
  const [moving] = next.splice(from, 1);
  next.splice(to, 0, moving);
  return next;
}

export function recordEditorChange(past: EditorBlock[][], current: EditorBlock[], next: EditorBlock[]) {
  return { past: [...past, current].slice(-20), current: next, future: [] as EditorBlock[][] };
}

export function undoEditorChange(past: EditorBlock[][], current: EditorBlock[], future: EditorBlock[][]) {
  const previous = past.at(-1);
  return previous ? { past: past.slice(0, -1), current: previous, future: [current, ...future].slice(0, 20) } : { past, current, future };
}

export function redoEditorChange(past: EditorBlock[][], current: EditorBlock[], future: EditorBlock[][]) {
  const next = future[0];
  return next ? { past: [...past, current].slice(-20), current: next, future: future.slice(1) } : { past, current, future };
}

export function createTemplateBlocks(template: PageTemplate, blocks: EditorBlock[]) {
  const images = blocks.filter(block => block.kind === "image");
  const text = blocks.find(block => block.kind === "text");
  const makeImage = (index: number) => images[index] ?? { id: `template-image-${index}`, kind: "image" as const, label: `Add image ${index + 1}`, content: "" };
  const makeText = (index: number) => ({ id: `template-text-${index}`, kind: "text" as const, label: `Panel caption ${index + 1}`, content: text?.content || "Add a little moment…" });
  if (template === "collage") return [makeImage(0), makeImage(1), makeImage(2), { id: "collage-caption", kind: "text" as const, label: "Collage caption", content: text?.content || "The small moments make the biggest memories." }];
  if (template === "comic") return [makeImage(0), makeText(1), makeImage(1), makeText(2), makeImage(2), makeText(3)];
  return blocks;
}

export function resolveTouchDropTargetId(element: { closest: (selector: string) => { getAttribute: (name: string) => string | null } | null } | null) {
  return element?.closest("[data-block-id]")?.getAttribute("data-block-id") ?? null;
}

export default function PageEditor({ blocks, onChange, template, onTemplateChange, reusableTemplates, onApplyReusable, onSaveReusable, savingReusable, bookType, pageNumber, familyComments, collaborationActivity = [], assets = [], printSize = "A4" }: { assets?: AssetSize[]; printSize?: PrintSize; blocks: EditorBlock[]; onChange: (blocks: EditorBlock[]) => void; template: PageTemplate; onTemplateChange: (template: PageTemplate) => void; reusableTemplates: Array<{ id: number; name: string; layout: PageTemplate; blocks: EditorBlock[] }>; onApplyReusable: (template: { id: number; name: string; layout: PageTemplate; blocks: EditorBlock[] }) => void; onSaveReusable: (name: string) => void; savingReusable: boolean; bookType: string; pageNumber: number; familyComments: string[]; collaborationActivity?: string[] }) {
  const { setPageContext } = useLivContext();
  const [past, setPast] = useState<EditorBlock[][]>([]);
  const [future, setFuture] = useState<EditorBlock[][]>([]);
  const commit = (next: EditorBlock[]) => {
    if (JSON.stringify(next) === JSON.stringify(blocks)) return;
    const transition = recordEditorChange(past, blocks, next);
    setPast(transition.past);
    setFuture(transition.future);
    onChange(transition.current);
  };
  const undo = () => { const transition = undoEditorChange(past, blocks, future); setPast(transition.past); setFuture(transition.future); onChange(transition.current); };
  const redo = () => { const transition = redoEditorChange(past, blocks, future); setPast(transition.past); setFuture(transition.future); onChange(transition.current); };
  const dragStart = (event: DragEvent<HTMLDivElement>, id: string) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", id); };
  const drop = (event: DragEvent<HTMLDivElement>, targetId: string) => { event.preventDefault(); const movingId = event.dataTransfer.getData("text/plain"); if (movingId) commit(moveEditorBlock(blocks, movingId, targetId)); };
  const touchEnd = (event: TouchEvent<HTMLDivElement>, sourceId: string) => { const touch = event.changedTouches.item(0); if (!touch) return; const targetId = resolveTouchDropTargetId(document.elementFromPoint(touch.clientX, touch.clientY)); if (targetId) commit(moveEditorBlock(blocks, sourceId, targetId)); };
  const addText = () => commit([...blocks, { id: crypto.randomUUID(), kind: "text", label: "New text", content: "Add a few words for this page…" }]);
  const applyTemplate = (nextTemplate: PageTemplate) => { onTemplateChange(nextTemplate); commit(createTemplateBlocks(nextTemplate, blocks)); };
  const saveTemplate = () => { const name = window.prompt("Name this reusable layout"); if (name?.trim()) onSaveReusable(name.trim()); };
  // Callers pass new arrays on every render, so compare by content: updating
  // Liv's context re-renders the page, and an identity-based dependency here
  // would loop forever ("Maximum update depth exceeded").
  const livContextKey = JSON.stringify({ bookType, pageNumber, layout: template, textBlocks: blocks.filter(block => block.kind === "text").map(block => block.content).filter(Boolean), familyComments, collaborationActivity });
  useEffect(() => { setPageContext(JSON.parse(livContextKey)); }, [livContextKey, setPageContext]);

  return <section className="mt-7 rounded-2xl border border-[#E6D5C1] bg-[#FFF9F2] p-4 sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="mt-1 font-display text-2xl text-[#553B2C]">Arrange the page</h2><p className="mt-1 text-sm leading-5 text-[#6A5546]">Drag with a mouse, or touch and release over another block on mobile. Every change can be undone.</p></div><div className="flex gap-2"><Button type="button" size="icon" variant="outline" aria-label="Undo last editor change" onClick={undo} disabled={!past.length} className="rounded-full border-[#D8BA9F] bg-white"><RotateCcw className="h-4 w-4" /></Button><Button type="button" size="icon" variant="outline" aria-label="Redo editor change" onClick={redo} disabled={!future.length} className="rounded-full border-[#D8BA9F] bg-white"><RotateCw className="h-4 w-4" /></Button><Button type="button" variant="outline" onClick={addText} className="rounded-full border-[#D8BA9F] bg-white"><Type className="mr-1 h-4 w-4" />Text</Button></div></div><div className="mt-5 grid gap-3 sm:grid-cols-3"><button type="button" onClick={() => applyTemplate("collage")} className={`rounded-xl border p-4 text-left ${template === "collage" ? "border-[#2E4254] bg-[#FCEEEF]" : "border-[#E5D6C5] bg-white hover:border-[#CDAA8D]"}`}><div className="mb-3 grid grid-cols-3 gap-1"><span className="h-8 rounded bg-[#D9B18F]" /><span className="row-span-2 rounded bg-[#BFD2B6]" /><span className="h-8 rounded bg-[#E8D1A6]" /><span className="h-8 rounded bg-[#B9C9D8]" /></div><span className="flex items-center gap-1 font-semibold text-[#5B4030]"><LayoutPanelTop className="h-4 w-4" />Collage</span><span className="mt-1 block text-xs leading-5 text-[#826B5A]">Three image moments and a closing caption.</span></button><button type="button" onClick={() => applyTemplate("comic")} className={`rounded-xl border p-4 text-left ${template === "comic" ? "border-[#2E4254] bg-[#FCEEEF]" : "border-[#E5D6C5] bg-white hover:border-[#CDAA8D]"}`}><div className="mb-3 grid grid-cols-3 gap-1"><span className="h-12 rounded bg-[#D9B18F]" /><span className="h-12 rounded bg-[#BFD2B6]" /><span className="h-12 rounded bg-[#E8D1A6]" /></div><span className="flex items-center gap-1 font-semibold text-[#5B4030]"><Sparkles className="h-4 w-4" />Comic</span><span className="mt-1 block text-xs leading-5 text-[#826B5A]">A picture-and-caption rhythm for story moments.</span></button><button type="button" onClick={() => applyTemplate("freeform")} className={`rounded-xl border p-4 text-left ${template === "freeform" ? "border-[#2E4254] bg-[#FCEEEF]" : "border-[#E5D6C5] bg-white hover:border-[#CDAA8D]"}`}><div className="mb-3 flex h-12 items-end gap-1 rounded bg-[#F1E2D2] p-2"><span className="h-5 w-7 rounded bg-[#BFD2B6]" /><span className="ml-auto h-8 w-11 rounded bg-[#D9B18F]" /></div><span className="flex items-center gap-1 font-semibold text-[#5B4030]"><Move className="h-4 w-4" />Freeform</span><span className="mt-1 block text-xs leading-5 text-[#826B5A]">Place private image and text blocks anywhere.</span></button></div>{template === "freeform" ? <FreeformCanvas blocks={blocks} onChange={commit} /> : null}<div className="mt-5 rounded-xl border border-[#E3D3C1] bg-white/70 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-[#634938]">Your reusable layouts</p><Button type="button" size="sm" variant="outline" onClick={saveTemplate} disabled={!blocks.length || savingReusable} className="rounded-full border-[#D8BA9F]">{savingReusable ? "Saving…" : "Save this layout"}</Button></div>{reusableTemplates.length ? <div className="mt-3 flex flex-wrap gap-2">{reusableTemplates.map(saved => <button key={saved.id} type="button" onClick={() => onApplyReusable(saved)} className="rounded-full border border-[#E5D5C3] bg-[#FFF9F1] px-3 py-1.5 text-xs font-medium text-[#664B3B] hover:border-[#3B536A]">{saved.name}</button>)}</div> : <p className="mt-2 text-xs text-[#6A5546]">Save a layout here to reuse it across future pages.</p>}</div><div className="mt-5 grid gap-3">{blocks.length ? blocks.map((block, index) => <div key={block.id} data-block-id={block.id} draggable onDragStart={event => dragStart(event, block.id)} onDragOver={event => event.preventDefault()} onDrop={event => drop(event, block.id)} onTouchEnd={event => touchEnd(event, block.id)} className="group flex touch-none gap-3 rounded-xl border border-[#E7D8C7] bg-white p-3 shadow-[0_4px_12px_rgba(88,62,42,.04)]"><div className="flex w-7 shrink-0 cursor-grab touch-none items-center justify-center text-[#B28C73] active:cursor-grabbing"><GripVertical className="h-5 w-5" /></div>{block.kind === "image" ? <div className="flex min-w-0 flex-1 items-center gap-3"><div className="grid h-14 w-16 shrink-0 place-items-center rounded-lg bg-[linear-gradient(135deg,#E7BFA6_0%,#E7BFA6_50%,#C7DDBF_50%,#C7DDBF_100%)] text-white"><ImagePlus className="h-5 w-5" /></div><div className="min-w-0"><p className="text-sm font-semibold text-[#2E4254]">Image block {index + 1}</p><p className="truncate text-sm font-medium text-[#614736]">{block.label}</p><p className="text-xs text-[#6A5546]">Kept private · positioned in reading order</p>{(() => { const warning = blockResolutionWarning(block, assets, printSize, template); return warning ? <ResolutionBadge check={warning} /> : null; })()}</div></div> : <div className="min-w-0 flex-1"><div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#2E4254]"><Type className="h-3.5 w-3.5" />Text block {index + 1}</div><textarea value={block.content} onChange={event => commit(blocks.map(item => item.id === block.id ? { ...item, content: event.target.value } : item))} className="min-h-20 w-full resize-none rounded-lg border border-[#E6D7C6] bg-[#FFFCF8] p-3 text-sm leading-6 text-[#654B3B] outline-none focus:border-[#3B536A]" /></div>}</div>) : <div className="rounded-xl border border-dashed border-[#D7BDA3] bg-white/70 p-6 text-center text-sm text-[#6A5546]">Choose a template, upload images, or add a text block to start arranging the page.</div>}</div></section>;
}
