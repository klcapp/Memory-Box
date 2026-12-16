import { Button } from "@/components/ui/button";
import type { EditorBlock } from "@/components/PageEditor";
import { ImagePlus, Move, Type } from "lucide-react";
import { PointerEvent, useRef } from "react";

type PositionedBlock = EditorBlock & { position?: { x: number; y: number; w: number; h: number } };

export function withFreeformPositions(blocks: PositionedBlock[]) {
  return blocks.map((block, index) => ({ ...block, position: block.position ?? { x: 10 + (index % 2) * 42, y: 10 + Math.floor(index / 2) * 34, w: block.kind === "text" ? 44 : 36, h: block.kind === "text" ? 20 : 28 } }));
}

export default function FreeformCanvas({ blocks, onChange }: { blocks: PositionedBlock[]; onChange: (blocks: PositionedBlock[]) => void }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const positioned = withFreeformPositions(blocks);
  const moveBlock = (event: PointerEvent<HTMLDivElement>, id: string) => {
    const target = event.currentTarget;
    const canvas = canvasRef.current;
    if (!canvas) return;
    target.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY };
    const original = positioned.find(block => block.id === id)?.position;
    const bounds = canvas.getBoundingClientRect();
    const onMove = (moveEvent: globalThis.PointerEvent) => { if (!original) return; const x = Math.max(0, Math.min(100 - original.w, original.x + ((moveEvent.clientX - start.x) / bounds.width) * 100)); const y = Math.max(0, Math.min(100 - original.h, original.y + ((moveEvent.clientY - start.y) / bounds.height) * 100)); onChange(positioned.map(block => block.id === id ? { ...block, position: { ...original, x, y } } : block)); };
    const onUp = () => { target.removeEventListener("pointermove", onMove); target.removeEventListener("pointerup", onUp); };
    target.addEventListener("pointermove", onMove); target.addEventListener("pointerup", onUp);
  };
  const addText = () => onChange([...positioned, { id: `freeform-text-${Date.now()}`, kind: "text", label: "New text", content: "Write a new memory…", position: { x: 24, y: 66, w: 52, h: 18 } }]);
  return <section className="rounded-[1.5rem] border border-[#DFCAB4] bg-[#FFF9F2] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#A95860]">Freeform arrangement</p><p className="mt-1 text-sm text-[#806C5D]">Drag photos, illustrations, and text anywhere on your page.</p></div><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={addText} className="rounded-full border-[#D9BFA5]"><Type className="mr-1 h-3.5 w-3.5" />Text</Button></div></div><div ref={canvasRef} className="relative mt-4 aspect-[1.35] overflow-hidden rounded-xl border border-[#DCC6AF] bg-[linear-gradient(135deg,#FFFDF8_0%,#F4E8D9_100%)] touch-none">{positioned.length ? positioned.map(block => <div key={block.id} onPointerDown={event => moveBlock(event, block.id)} className={`absolute cursor-grab select-none rounded-lg border p-2 shadow-sm active:cursor-grabbing ${block.kind === "image" ? "border-[#D2B08E] bg-[#EBC8A8]" : "border-[#C9DAC4] bg-[#EDF5E8]"}`} style={{ left: `${block.position!.x}%`, top: `${block.position!.y}%`, width: `${block.position!.w}%`, height: `${block.position!.h}%` }}><Move className="absolute right-1 top-1 h-3 w-3 text-[#9A775D]" />{block.kind === "image" ? <><ImagePlus className="h-4 w-4 text-[#9A604B]" /><p className="mt-2 line-clamp-2 text-[10px] font-semibold text-[#76513D]">{block.label}</p></> : <p className="pr-2 text-xs leading-4 text-[#4F684C]">{block.content || "Add your words…"}</p>}</div>) : <div className="grid h-full place-items-center text-center"><div><ImagePlus className="mx-auto h-7 w-7 text-[#B98767]" /><p className="mt-2 text-sm text-[#806C5D]">Add private photos or text blocks, then position them here.</p></div></div>}</div></section>;
}
