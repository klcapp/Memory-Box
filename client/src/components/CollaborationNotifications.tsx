import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { Bell, Check } from "lucide-react";

export default function CollaborationNotifications() {
  const utils = trpc.useUtils();
  const { data: alerts = [] } = trpc.collaboration.listCollaborationNotifications.useQuery();
  const markRead = trpc.collaboration.markCollaborationNotificationRead.useMutation({ onSuccess: () => utils.collaboration.listCollaborationNotifications.invalidate() });
  const unread = alerts.filter(item => !item.readAt).length;
  return <section className="rounded-[1.6rem] border border-[#E5D5C2] bg-[#FFF9F2] p-5"><div className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#E3EAF1] text-[#2E4254]"><Bell className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#33251C]">Collaboration updates</p><p className="text-xs text-[#6A5546]">Invitations and access changes.</p></div></div>{unread ? <span className="rounded-full bg-[#2E4254] px-2 py-1 text-xs font-bold text-white">{unread}</span> : null}</div><div className="mt-4 space-y-2">{alerts.length ? alerts.map(alert => <button key={alert.id} onClick={() => !alert.readAt && markRead.mutate({ notificationId: alert.id })} className={`w-full rounded-xl border p-3 text-left ${alert.readAt ? "border-[#EEE2D2] bg-white/60" : "border-[#E9BEC5] bg-[#FFF0F2]"}`}><p className="text-sm leading-5 text-[#604435]">{alert.message}</p><p className="mt-1 text-xs text-[#6A5546]">{new Date(alert.createdAt).toLocaleString()} {!alert.readAt ? "· new" : "· read"}</p></button>) : <p className="rounded-xl bg-white/70 p-3 text-sm text-[#6A5546]">No collaboration updates yet.</p>}</div></section>;
}
