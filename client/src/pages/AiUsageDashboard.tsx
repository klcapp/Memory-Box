import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, Gauge, Lightbulb, Sparkles, WandSparkles } from "lucide-react";
import { useLocation } from "wouter";

const segments = [
  { key: "guidance", icon: Lightbulb, title: "Liv guidance", description: "Short studio and layout help" },
  { key: "proofTemplate", icon: Sparkles, title: "Proof templates", description: "Focused proof-note recommendations" },
  { key: "finalPolish", icon: WandSparkles, title: "Final story polish", description: "Optional higher-quality finishing pass" },
] as const;

export default function AiUsageDashboard() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const { data: usage, isLoading } = trpc.liv.getUsage.useQuery(undefined, { enabled: isAuthenticated });

  if (!isAuthenticated) return <div className="min-h-screen bg-[#FBF6ED] p-6"><div className="mx-auto mt-24 max-w-md rounded-[2rem] bg-white p-9 text-center soft-shadow"><Gauge className="mx-auto h-9 w-9 text-[#73906E]" /><h1 className="mt-4 font-display text-3xl text-[#54382A]">Your AI usage is private.</h1><p className="mt-3 leading-6 text-[#806C5D]">Sign in to view your monthly request allowance and token usage.</p><Button onClick={() => startLogin()} className="mt-6 rounded-full bg-[#A95860]">Sign in</Button></div></div>;
  const percent = usage ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  return <div className="min-h-screen bg-[#FBF6ED]"><header className="border-b border-[#ECDDCB]"><div className="container flex h-20 items-center justify-between"><button onClick={() => setLocation("/my-books")} className="flex items-center gap-2 text-sm font-semibold text-[#6F5444]"><ArrowLeft className="h-4 w-4" />My books</button><p className="font-display text-xl text-[#54382A]">AI usage</p><span className="w-20" /></div></header><main className="container max-w-5xl py-10"><p className="text-xs font-bold uppercase tracking-[.18em] text-[#73906E]">Your studio allowance</p><h1 className="mt-2 font-display text-4xl tracking-[-.03em] text-[#54382A]">A clear view of your AI use.</h1><p className="mt-3 max-w-2xl leading-7 text-[#806C5D]">Liv uses the economical model by default. Higher-quality final story polish uses more of your monthly request allowance.</p>{isLoading ? <p className="mt-10 text-[#806C5D]">Loading your private usage summary…</p> : usage ? <><Card className="mt-8 border-[#E7D7C5] bg-white/80 shadow-none"><CardContent className="p-6 sm:p-8"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-[#806C5D]">Monthly AI request quota</p><p className="mt-1 font-display text-5xl text-[#54382A]">{usage.remaining} <span className="text-2xl text-[#806C5D]">left</span></p></div><p className="text-sm text-[#806C5D]">{usage.used} of {usage.limit} request credits used</p></div><Progress value={percent} className="mt-6 h-3 bg-[#F1E6D9] [&>div]:bg-[#73906E]" /><p className="mt-3 text-xs leading-5 text-[#8B7462]">Your quota refreshes at the beginning of each calendar month. Final polish in high-quality mode uses 3 request credits.</p></CardContent></Card><div className="mt-7 grid gap-5 md:grid-cols-3">{segments.map(({ key, icon: Icon, title, description }) => { const item = usage.byFeature[key]; return <Card key={key} className="border-[#E7D7C5] bg-white/70 shadow-none"><CardHeader className="pb-3"><Icon className="h-5 w-5 text-[#A95860]" /><CardTitle className="mt-3 font-display text-xl text-[#54382A]">{title}</CardTitle></CardHeader><CardContent><p className="text-3xl font-semibold text-[#54382A]">{item.tokens.toLocaleString()}</p><p className="text-xs uppercase tracking-wider text-[#897262]">tokens recorded</p><p className="mt-3 text-sm text-[#806C5D]">{item.requests} request credit{item.requests === 1 ? "" : "s"} · {description}</p></CardContent></Card>; })}</div><div className="mt-7 rounded-2xl border border-[#D2E0CC] bg-[#EAF1E5] p-5 text-sm leading-6 text-[#526A50]"><Sparkles className="mr-2 inline h-4 w-4" />Final polish is currently <strong>{usage.highQualityFinalPolish ? "high quality" : "economical"}</strong>. You can change this only from your storybook editor, where the owner and the selected book are verified.</div></> : null}</main></div>;
}
