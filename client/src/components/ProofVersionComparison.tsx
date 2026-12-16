import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Columns2, FileSearch, Lightbulb, Loader2, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export const PROOF_NOTE_TEMPLATES = [
  { label: "Ready to approve", text: "This proof is ready for approval. Please proceed with the selected version.", category: "approval", applicableBookType: "all" },
  { label: "Cover refinement", text: "Please refine the cover balance, title placement, and visual breathing room before approval.", category: "cover and layout", applicableBookType: "all" },
  { label: "Typography check", text: "Please review the text sizing, line breaks, and spacing for comfortable reading.", category: "copy and typography", applicableBookType: "all" },
  { label: "Layout adjustment", text: "Please adjust the page layout so the images and story blocks feel more balanced.", category: "cover and layout", applicableBookType: "all" },
  { label: "One final check", text: "Please complete one final check for names, dates, page order, and dedication copy.", category: "final review", applicableBookType: "all" },
] as const;

type TemplateCategory = "all" | "approval" | "cover and layout" | "copy and typography" | "final review";
type TemplateOption = { id: string; name: string; text: string; category: Exclude<TemplateCategory, "all">; applicableBookType: string; custom: boolean };
const categories: Array<{ value: TemplateCategory; label: string }> = [{ value: "all", label: "All stages" }, { value: "approval", label: "Approval" }, { value: "cover and layout", label: "Cover & layout" }, { value: "copy and typography", label: "Copy & type" }, { value: "final review", label: "Final review" }];

function ProofNote({ bookId, snapshotId, version, bookType, recentEdits }: { bookId: number; snapshotId: number | null; version?: number; bookType: string; recentEdits: string[] }) {
  const utils = trpc.useUtils();
  const { data: saved } = trpc.collaboration.getProofVersionNote.useQuery({ bookId, snapshotId: snapshotId ?? 1 }, { enabled: Boolean(snapshotId) });
  const { data: savedTemplates = [] } = trpc.collaboration.listProofNoteTemplates.useQuery();
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<TemplateCategory>("all");
  const [showCustom, setShowCustom] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customContent, setCustomContent] = useState("");
  const [customCategory, setCustomCategory] = useState<Exclude<TemplateCategory, "all">>("approval");
  const save = trpc.collaboration.saveProofVersionNote.useMutation({ onSuccess: () => snapshotId && utils.collaboration.getProofVersionNote.invalidate({ bookId, snapshotId }) });
  const saveTemplate = trpc.collaboration.saveProofNoteTemplate.useMutation({ onSuccess: () => { utils.collaboration.listProofNoteTemplates.invalidate(); setCustomName(""); setCustomContent(""); setShowCustom(false); } });
  const deleteTemplate = trpc.collaboration.deleteProofNoteTemplate.useMutation({ onSuccess: () => utils.collaboration.listProofNoteTemplates.invalidate() });
  const recommendation = trpc.liv.recommendProofNote.useMutation();
  const allTemplates = useMemo<TemplateOption[]>(() => [
    ...PROOF_NOTE_TEMPLATES.map(template => ({ id: `built-in-${template.label}`, name: template.label, text: template.text, category: template.category, applicableBookType: template.applicableBookType, custom: false })),
    ...savedTemplates.map(template => ({ id: `custom-${template.id}`, name: template.name, text: template.content, category: template.category, applicableBookType: template.applicableBookType, custom: true })),
  ], [savedTemplates]);
  const relevantTemplates = useMemo(() => allTemplates.filter(template => (category === "all" || template.category === category) && (template.applicableBookType === "all" || template.applicableBookType === bookType)), [allTemplates, bookType, category]);
  const recommendationKey = useMemo(() => `${bookType}-${recentEdits.join("|")}-${allTemplates.map(template => template.name).join("|")}`, [bookType, recentEdits, allTemplates]);
  useEffect(() => setNote(saved?.note ?? ""), [saved?.note, snapshotId]);
  useEffect(() => { if (allTemplates.length) recommendation.mutate({ bookType, recentEdits, templates: allTemplates.map(template => ({ name: template.name, category: template.category, content: template.text })) }); }, [recommendationKey]);
  if (!snapshotId) return null;
  const recommendedTemplate = allTemplates.find(template => template.name === recommendation.data?.templateName);
  return <div className="border-t border-[#E0EBDD] p-3"><label className="flex items-center gap-1 text-[11px] font-semibold text-[#587355]"><MessageSquareText className="h-3.5 w-3.5" />Owner notes for v{version ?? ""}</label><div className="mt-2 flex items-center gap-2"><select value={category} onChange={event => setCategory(event.target.value as TemplateCategory)} className="h-8 flex-1 rounded-lg border border-[#CEE0C8] bg-[#FBFEF9] px-2 text-[11px] text-[#587355]">{categories.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select><Button type="button" variant="outline" size="sm" onClick={() => setShowCustom(!showCustom)} className="h-8 rounded-full border-[#B6CBAF] px-2 text-[11px] text-[#587355]"><Plus className="mr-1 h-3 w-3" />Custom</Button></div>{recommendedTemplate ? <button type="button" onClick={() => setNote(recommendedTemplate.text)} className="mt-2 w-full rounded-lg bg-[#EEF6E9] p-2 text-left text-[11px] leading-4 text-[#557052]"><Lightbulb className="mr-1 inline h-3.5 w-3.5" /><strong>Liv suggests “{recommendedTemplate.name}”</strong> · {recommendation.data?.reason}</button> : null}<div className="mt-2 flex flex-wrap gap-1.5">{relevantTemplates.map(template => <span key={template.id} className="inline-flex overflow-hidden rounded-full border border-[#CEE0C8] bg-[#FBFEF9]"><button type="button" onClick={() => setNote(template.text)} className="px-2 py-1 text-[10px] font-medium text-[#587355] transition hover:bg-[#E8F2E3]">{template.name}</button>{template.custom ? <button type="button" aria-label={`Delete ${template.name}`} onClick={() => deleteTemplate.mutate({ templateId: Number(template.id.replace("custom-", "")) })} className="border-l border-[#CEE0C8] px-1.5 text-[#9A6B62] hover:bg-[#FFF0F0]"><Trash2 className="h-3 w-3" /></button> : null}</span>)}</div>{showCustom ? <div className="mt-3 rounded-xl border border-[#D8E7D2] bg-[#FBFEF9] p-3"><Input value={customName} onChange={event => setCustomName(event.target.value)} placeholder="Template name" className="h-8 rounded-lg border-[#CEE0C8] bg-white text-xs" /><select value={customCategory} onChange={event => setCustomCategory(event.target.value as Exclude<TemplateCategory, "all">)} className="mt-2 h-8 w-full rounded-lg border border-[#CEE0C8] bg-white px-2 text-xs text-[#587355]">{categories.slice(1).map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select><Textarea value={customContent} onChange={event => setCustomContent(event.target.value)} placeholder="Reusable proof-note wording…" className="mt-2 min-h-16 resize-none rounded-lg border-[#CEE0C8] bg-white p-2 text-xs" /><Button size="sm" variant="outline" disabled={!customName.trim() || !customContent.trim() || saveTemplate.isPending} onClick={() => saveTemplate.mutate({ name: customName, category: customCategory, applicableBookType: bookType || "all", content: customContent })} className="mt-2 h-7 rounded-full border-[#B6CBAF] px-3 text-xs text-[#587355]">Save personal template</Button></div> : null}<Textarea value={note} onChange={event => setNote(event.target.value)} placeholder="Record what changed or what needs review…" className="mt-2 min-h-16 resize-none rounded-lg border-[#CEE0C8] bg-[#FBFEF9] p-2 text-xs leading-5" /><Button size="sm" variant="outline" disabled={!note.trim() || save.isPending} onClick={() => save.mutate({ bookId, snapshotId, note })} className="mt-2 h-7 rounded-full border-[#B6CBAF] px-3 text-xs text-[#587355]">{save.isPending ? "Saving…" : saved?.note ? "Update note" : "Save note"}</Button></div>;
}

export default function ProofVersionComparison({ bookId }: { bookId: number }) {
  const { data: versions = [] } = trpc.collaboration.listProofVersions.useQuery({ bookId });
  const { data: details } = trpc.collaboration.sharedBookDetails.useQuery({ bookId });
  const { data: activity = [] } = trpc.collaboration.listBookActivity.useQuery({ bookId });
  const recentEdits = useMemo(() => activity.slice(0, 10).map(item => item.message), [activity]);
  const bookType = details?.bookType ?? "all";
  const [leftId, setLeftId] = useState<number | null>(null);
  const [rightId, setRightId] = useState<number | null>(null);
  useEffect(() => { if (!leftId && versions[0]) setLeftId(versions[0].id); if (!rightId && versions[1]) setRightId(versions[1].id); }, [versions, leftId, rightId]);
  const left = trpc.collaboration.getProofVersion.useQuery({ bookId, snapshotId: leftId ?? 1 }, { enabled: Boolean(leftId) });
  const right = trpc.collaboration.getProofVersion.useQuery({ bookId, snapshotId: rightId ?? 1 }, { enabled: Boolean(rightId) });
  const selector = (value: number | null, change: (id: number) => void, label: string) => <label className="block text-xs font-semibold text-[#5B7258]">{label}<select value={value ?? ""} onChange={event => change(Number(event.target.value))} className="mt-1 h-9 w-full rounded-lg border border-[#CFE0C9] bg-white px-2 text-xs text-[#536851]">{versions.map(version => <option key={version.id} value={version.id}>Proof v{version.proofVersion} · {new Date(version.createdAt).toLocaleDateString()}</option>)}</select></label>;
  const panes = [{ result: left, label: "Left", snapshotId: leftId }, { result: right, label: "Right", snapshotId: rightId }];
  return <section className="mt-5 rounded-[1.5rem] border border-[#D9E4D3] bg-[#F7FBF4] p-4"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#DDECD8] text-[#587355]"><Columns2 className="h-4 w-4" /></span><div><p className="text-sm font-semibold text-[#496148]">Compare proof versions</p><p className="text-xs text-[#6E806D]">Review two watermarked page proofs and keep a decision note with each one.</p></div></div>{versions.length < 2 ? <div className="mt-4 rounded-xl bg-white/70 p-3 text-xs leading-5 text-[#738171]"><FileSearch className="mr-1 inline h-3.5 w-3.5" />Generate another proof after edits to compare versions here.</div> : <><div className="mt-4 grid gap-3 sm:grid-cols-2">{selector(leftId, setLeftId, "Left proof")}{selector(rightId, setRightId, "Right proof")}</div><div className="mt-4 grid gap-3 md:grid-cols-2">{panes.map(({ result, label, snapshotId }) => <div key={label} className="overflow-hidden rounded-xl border border-[#CEE0C8] bg-white"><p className="border-b border-[#E0EBDD] px-3 py-2 text-xs font-semibold text-[#587355]">{label} proof {result.data ? `v${result.data.proofVersion}` : ""}</p>{result.isLoading ? <div className="grid h-52 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-[#6E8A69]" /></div> : result.data?.proofDataUri ? <iframe title={`${label} watermarked proof`} src={result.data.proofDataUri} className="h-56 w-full bg-white" /> : <div className="grid h-52 place-items-center p-4 text-center text-xs text-[#8A725F]">Select a proof version to compare.</div>}<ProofNote bookId={bookId} snapshotId={snapshotId} version={result.data?.proofVersion} bookType={bookType} recentEdits={recentEdits} /></div>)}</div><Button variant="outline" className="mt-3 rounded-full border-[#B6CBAF] text-[#587355]" onClick={() => { setLeftId(versions[0]?.id ?? null); setRightId(versions[1]?.id ?? null); }}>Compare latest two</Button></>}</section>;
}
