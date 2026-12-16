import { trpc } from "@/lib/trpc";
import { activityPresenceSummary } from "@/lib/collaborationActivity";
import { UsersRound } from "lucide-react";
import React from "react";
import { useEffect, useRef } from "react";

type PresenceAvatarPerson = { userId: number; displayName: string; initials: string; pageId?: number | null };

export function PresenceAvatar({ person, color, onJumpToPage }: { person: PresenceAvatarPerson; color: string; onJumpToPage?: (pageId: number) => void }) {
  return <button title={person.pageId ? `Open ${person.displayName}'s active page` : person.displayName} onClick={() => person.pageId && onJumpToPage?.(person.pageId)} className={`grid h-8 w-8 place-items-center rounded-full border-2 border-[#F4F9F1] text-[10px] font-bold text-white transition hover:z-10 hover:scale-110 focus:z-10 focus:outline-none focus:ring-2 focus:ring-[#A95860] ${color}`}>{person.initials}</button>;
}

export default function PresenceBar({ bookId, pageId, cursor, onPresence, onJumpToPage }: { bookId: number; pageId: number | null; cursor?: { x: number; y: number }; onPresence?: (people: Array<{ userId: number; displayName: string; cursorX: number | null; cursorY: number | null; pageId: number | null }>) => void; onJumpToPage?: (pageId: number) => void }) {
  const heartbeat = trpc.collaboration.heartbeatPresence.useMutation();
  const { data: presence = [] } = trpc.collaboration.listPresence.useQuery({ bookId, pageId }, { refetchInterval: 15_000 });
  const cursorRef = useRef(cursor);
  useEffect(() => { cursorRef.current = cursor; }, [cursor]);
  useEffect(() => { const beat = () => heartbeat.mutate({ bookId, pageId, cursorX: cursorRef.current?.x ?? null, cursorY: cursorRef.current?.y ?? null }); beat(); const interval = window.setInterval(beat, 15_000); return () => window.clearInterval(interval); }, [bookId, pageId]);
  useEffect(() => { onPresence?.(presence); }, [onPresence, presence]);
  const avatars = activityPresenceSummary(presence) as Array<{ userId: number; displayName: string; initials: string; pageId?: number | null }>;
  return <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D7E4D2] bg-[#F4F9F1] px-4 py-3"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#DDECD8] text-[#587355]"><UsersRound className="h-4 w-4" /></span><p className="mr-1 text-xs font-semibold text-[#587355]">On this page</p>{avatars.length ? <div className="flex -space-x-2">{avatars.map((person, index) => <PresenceAvatar key={person.userId} person={person} color={["bg-[#B46D83]", "bg-[#6E8A69]", "bg-[#C58563]", "bg-[#657E98]", "bg-[#A2776A"][index % 5]} onJumpToPage={onJumpToPage} />)}</div> : <span className="text-xs text-[#748171]">Just you, for now.</span>}<span className="ml-auto text-xs text-[#748171]">Select an avatar to follow their page</span></div>;
}
