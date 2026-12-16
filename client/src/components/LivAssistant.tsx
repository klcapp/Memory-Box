import { AIChatBox, type Message } from "@/components/AIChatBox";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { MessageCircleHeart } from "lucide-react";
import { useState } from "react";
import { useLivContext } from "@/contexts/LivContext";
import { getLivQuickReplies } from "@/lib/livQuickReplies";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { Progress } from "@/components/ui/progress";

export default function LivAssistant() {
  const [messages, setMessages] = useState<Message[]>([]);
  const { isAuthenticated } = useAuth();
  const { pageContext } = useLivContext();
  const { data: usage } = trpc.liv.getUsage.useQuery(undefined, { enabled: isAuthenticated });
  const ask = trpc.liv.ask.useMutation({ onSuccess: result => setMessages(previous => [...previous, { role: "assistant", content: result.content }]) });
  const send = (content: string) => { if (!isAuthenticated) { startLogin(); return; } const next = [...messages, { role: "user" as const, content }]; setMessages(next); ask.mutate({ messages: next.map(message => ({ role: message.role === "assistant" ? "assistant" as const : "user" as const, content: message.content })), pageContext }); };
  const quickReplies = getLivQuickReplies(pageContext);
  const quotaPercent = usage ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  return <Dialog><DialogTrigger asChild><Button className="fixed bottom-5 right-5 z-50 h-12 rounded-full bg-[#6E8A69] px-4 shadow-[0_12px_25px_rgba(68,91,65,.28)] hover:bg-[#587353]"><MessageCircleHeart className="mr-2 h-5 w-5" />Ask Liv</Button></DialogTrigger><DialogContent className="max-w-md border-[#E4D1BD] bg-[#FFFCF7] p-0"><DialogHeader className="border-b border-[#EADBC9] px-6 py-5"><DialogTitle className="font-display text-2xl text-[#563B2C]">Liv, your studio guide</DialogTitle><p className="mt-1 text-sm text-[#806C5D]">{pageContext ? `Looking at page ${pageContext.pageNumber}: ${pageContext.layout} layout.` : "Ask about books, templates, private previews or sharing with family."}</p>{usage ? <div className="mt-4 rounded-xl bg-[#EEF4E9] px-3 py-2"><div className="flex justify-between text-xs text-[#536B51]"><span>{usage.remaining} AI requests left this month</span><span>{usage.used}/{usage.limit}</span></div><Progress value={quotaPercent} className="mt-2 h-1.5 bg-[#D9E7D1] [&>div]:bg-[#6E8A69]" /></div> : null}</DialogHeader>{isAuthenticated ? <AIChatBox messages={messages} onSendMessage={send} isLoading={ask.isPending} assistantLabel="Liv" height="420px" className="rounded-none border-0 shadow-none" placeholder="How do I start a storybook?" emptyStateMessage="Liv is here to help you make the next step feel simple." suggestedPrompts={quickReplies} quickReplies={quickReplies} /> : <div className="p-7 text-center"><p className="text-sm leading-6 text-[#806C5D]">Sign in to use Liv and keep a private view of your monthly AI request allowance.</p><Button className="mt-5 rounded-full bg-[#A95860]" onClick={() => startLogin()}>Sign in to ask Liv</Button></div>}</DialogContent></Dialog>;
}
