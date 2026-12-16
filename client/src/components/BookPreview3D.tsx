import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";

export function pageTurnState(direction: number) {
  return {
    initial: { opacity: 0, rotateY: direction > 0 ? -72 : 72, x: direction > 0 ? 30 : -30 },
    exit: { opacity: 0, rotateY: direction > 0 ? 72 : -72, x: direction > 0 ? -30 : 30 },
    transformOrigin: direction > 0 ? "left center" : "right center",
  };
}

export default function BookPreview3D({ frame, onPrevious, onNext }: { frame?: { page: number; pageCount: number; frameDataUri: string; protection: { serverRenderedWatermark: boolean } }; onPrevious: () => void; onNext: () => void }) {
  const [direction, setDirection] = useState(1);
  const previous = () => { setDirection(-1); onPrevious(); };
  const next = () => { setDirection(1); onNext(); };
  const turn = pageTurnState(direction);
  return <div className="rounded-[1.45rem] bg-[#EBDAC9] p-4"><div className="relative mx-auto max-w-[470px]" style={{ perspective: "1800px" }}><AnimatePresence mode="wait" initial={false}>{frame ? <motion.div key={frame.page} initial={turn.initial} animate={{ opacity: 1, rotateY: 0, x: 0 }} exit={turn.exit} transition={{ type: "spring", stiffness: 165, damping: 21, mass: 0.75 }} style={{ transformStyle: "preserve-3d", transformOrigin: turn.transformOrigin }} className="relative overflow-hidden rounded-lg bg-white shadow-[12px_15px_26px_rgba(81,55,37,.25)]"><img src={frame.frameDataUri} alt={`Protected preview page ${frame.page}`} draggable={false} className="block w-full select-none" /><div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/10 to-transparent" /></motion.div> : <div className="aspect-[1.33] animate-pulse rounded-lg bg-[#FDF8F1]" />}</AnimatePresence></div><div className="mt-4 flex items-center justify-between"><Button size="icon" variant="outline" onClick={previous} disabled={!frame || frame.page <= 1} className="rounded-full border-[#D6B99D] bg-white"><ChevronLeft className="h-4 w-4" /></Button><p className="flex items-center gap-1 text-xs text-[#7A6455]"><ShieldCheck className="h-3.5 w-3.5 text-[#6A8569]" />{frame ? `Page ${frame.page} of ${frame.pageCount}` : "Rendering protected pages…"}</p><Button size="icon" variant="outline" onClick={next} disabled={!frame || frame.page >= frame.pageCount} className="rounded-full border-[#D6B99D] bg-white"><ChevronRight className="h-4 w-4" /></Button></div></div>;
}
