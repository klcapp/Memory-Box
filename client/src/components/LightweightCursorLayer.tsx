import { MousePointer2 } from "lucide-react";
import React from "react";

export type LightweightCursor = { userId: number; displayName: string; cursorX: number | null; cursorY: number | null };

const colors = ["text-[#B46D83]", "text-[#6E8A69]", "text-[#657E98]", "text-[#B47A51]"];

export function visibleCursorPositions(cursors: LightweightCursor[]) {
  return cursors.filter(cursor => cursor.cursorX !== null && cursor.cursorY !== null).map(cursor => ({ ...cursor, left: `${(cursor.cursorX ?? 0) / 10}%`, top: `${(cursor.cursorY ?? 0) / 10}%` }));
}

export default function LightweightCursorLayer({ cursors }: { cursors: LightweightCursor[] }) {
  const visible = visibleCursorPositions(cursors);
  return <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">{visible.map((cursor, index) => <div key={cursor.userId} className={`absolute z-20 -translate-x-1 -translate-y-1 ${colors[index % colors.length]}`} style={{ left: cursor.left, top: cursor.top }}><MousePointer2 className="h-5 w-5 fill-current" /><span className="ml-2 inline-block rounded-full bg-[#54382A] px-2 py-0.5 text-[10px] font-semibold text-white shadow-sm">{cursor.displayName}</span></div>)}</div>;
}
