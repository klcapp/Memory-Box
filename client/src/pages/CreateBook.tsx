import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import BookPreview3D from "@/components/BookPreview3D";
import Book3D, { clothFor, finishFor } from "@/components/Book3D";
import { bookTypeLabel } from "@/components/BookshelfItem";
import { toast } from "sonner";
import PageEditor, { blockResolutionWarning, EditorBlock } from "@/components/PageEditor";
import PageThumbnailSidebar, { type SavedBookPage } from "@/components/PageThumbnailSidebar";
import FamilyFeedbackPanel from "@/components/FamilyFeedbackPanel";
import { ArrowLeft, ArrowRight, BookMarked, Check, FileText, ImagePlus, LockKeyhole, Palette, Sparkles, WandSparkles, Upload } from "lucide-react";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";

type Flow = "album" | "storybook" | "occasion";
type Occasion = "newborn" | "new sibling" | "big bro/sis" | "birthday" | "bedtime";

const occasionOptions: Array<{ value: Occasion; label: string; description: string; tint: string }> = [
  { value: "newborn", label: "newborn", description: "Their first weeks, and the people waiting to meet them.", tint: "bg-[#F1DCD0]" },
  { value: "new sibling", label: "new sibling", description: "For the day the family grows by one.", tint: "bg-[#E9D6C2]" },
  { value: "big bro/sis", label: "big bro/sis", description: "Helps an older child get ready for the new baby.", tint: "bg-[#D7E5D1]" },
  { value: "birthday", label: "birthday", description: "A story about the year they just had.", tint: "bg-[#C9D6E2]" },
  { value: "bedtime", label: "bedtime", description: "A short story to read at the end of the day.", tint: "bg-[#DAD8EB]" },
];

function stepsFor(flow: Flow) { return flow === "album" ? ["Style", "Photos", "Cover", "Preview"] : flow === "storybook" ? ["Story", "Artwork", "Cover", "Preview"] : ["Occasion", "Character", "Cover", "Preview"]; }

function CoverMock({ title, coverStyle, coverColor, characterName, protectedPreview = false }: { title: string; coverStyle: string; coverColor: string; characterName?: string; protectedPreview?: boolean }) {
  const finishName = coverStyle === "special" ? "Special edition" : coverStyle === "leather" ? "Leather" : "Canvas";
  return <figure className="flex flex-col items-center">
    <div className="flex h-[300px] w-full items-end justify-center pb-4">
      <Book3D title={title || "A little book"} byline={characterName ? `Made for ${characterName}` : undefined} cloth={clothFor(coverColor)} finish={finishFor(coverStyle)} width={170} thickness={coverStyle === "leather" ? 30 : 26} turn={-6} watermark={protectedPreview ? "Preview, not for printing" : undefined} />
    </div>
    <figcaption className="mt-3 text-center text-sm text-[#6A5546]"><span className="capitalize">{coverColor}</span> {finishName.toLowerCase()} cover</figcaption>
  </figure>;
}

export default function CreateBook() {
  const [, params] = useRoute("/create/:flow");
  const flow = (["album", "storybook", "occasion"].includes(params?.flow ?? "") ? params?.flow : "album") as Flow;
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const [step, setStep] = useState(0);
  const [bookId, setBookId] = useState<number | null>(null);
  const [title, setTitle] = useState(flow === "album" ? "The year we loved" : flow === "storybook" ? "A story for you" : "A book made just for you");
  const [dedication, setDedication] = useState("With all our love, for every new adventure.");
  const [coverStyle, setCoverStyle] = useState("canvas");
  const [coverColor, setCoverColor] = useState("ivory");
  const [coverDate, setCoverDate] = useState("2026");
  const [printSize, setPrintSize] = useState("A4");
  const [paperFinish, setPaperFinish] = useState("matte");
  const [coverLayout, setCoverLayout] = useState("classic");
  const [occasion, setOccasion] = useState<Occasion>(() => {
    const requested = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("occasion");
    return occasionOptions.some(option => option.value === requested) ? requested as Occasion : "newborn";
  });
  const [audience, setAudience] = useState("both");
  const [characterName, setCharacterName] = useState("");
  const [characterLook, setCharacterLook] = useState("curls");
  const [storyText, setStoryText] = useState("");
  const [storyTheme, setStoryTheme] = useState("bedtime");
  const [photoNotes, setPhotoNotes] = useState("");
  const [uploadedNames, setUploadedNames] = useState<string[]>([]);
  const [pageLayout, setPageLayout] = useState(flow === "storybook" ? "story spread" : "two-up");
  const [editorBlocks, setEditorBlocks] = useState<EditorBlock[]>([]);
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [checkedEveryPage, setCheckedEveryPage] = useState(false);
  // "?book=12" reopens a saved book from the shelf instead of starting a new one.
  const requestedBookId = useMemo(() => { const value = Number(typeof window === "undefined" ? NaN : new URLSearchParams(window.location.search).get("book")); return Number.isInteger(value) && value > 0 ? value : null; }, []);
  const { data: ownBooks, isLoading: loadingOwnBooks } = trpc.books.list.useQuery(undefined, { enabled: isAuthenticated && requestedBookId !== null });
  const resumedBook = requestedBookId ? ownBooks?.find(book => book.id === requestedBookId) : undefined;
  const hydrated = useRef(false);
  useEffect(() => {
    if (!resumedBook || hydrated.current) return;
    hydrated.current = true;
    setBookId(resumedBook.id);
    setTitle(resumedBook.title);
    setDedication(resumedBook.dedication ?? "");
    if (resumedBook.coverStyle) setCoverStyle(resumedBook.coverStyle);
    if (resumedBook.coverColor) setCoverColor(resumedBook.coverColor);
    if (resumedBook.coverDate) setCoverDate(resumedBook.coverDate);
    setPrintSize(resumedBook.printSize);
    setPaperFinish(resumedBook.paperFinish);
    setCoverLayout(resumedBook.coverLayout);
    setAudience(resumedBook.audience);
    setCharacterName(resumedBook.characterName ?? "");
    if (resumedBook.characterLook) setCharacterLook(resumedBook.characterLook);
    if (occasionOptions.some(option => option.value === resumedBook.bookType)) setOccasion(resumedBook.bookType as Occasion);
    // Albums and storybooks open on their pages; occasion books on the occasion.
    setStep(flow === "occasion" ? 0 : 1);
    setReady(true);
  }, [flow, resumedBook]);
  const [ready, setReady] = useState(false);
  const steps = stepsFor(flow);
  const type = useMemo(() => flow === "album" ? "photo album" as const : flow === "storybook" ? "children's storybook" as const : occasion, [flow, occasion]);
  const createBook = trpc.books.create.useMutation({ onSuccess: data => { setBookId(data.id); utils.books.list.invalidate(); } });
  const updateBook = trpc.books.update.useMutation();
  const addPage = trpc.books.addPage.useMutation();
  const updatePage = trpc.books.updatePage.useMutation();
  const submitOrder = trpc.books.submitOrder.useMutation();
  const upload = trpc.assets.upload.useMutation();
  const suggestStory = trpc.books.suggestStory.useMutation();
  const { data: aiUsage } = trpc.liv.getUsage.useQuery(undefined, { enabled: isAuthenticated });
  const setFinalPolishQuality = trpc.liv.setFinalPolishQuality.useMutation({ onSuccess: () => utils.liv.getUsage.invalidate() });
  const finalPolish = trpc.liv.finalPolish.useMutation({ onSuccess: result => { setStoryText(result.content); utils.liv.getUsage.invalidate(); } });
  const { data: storyAlternatives = [] } = trpc.books.listStoryAlternatives.useQuery({ bookId: bookId ?? 1 }, { enabled: Boolean(bookId) && flow === "storybook" });
  const applyStoryAlternative = trpc.books.applyStoryAlternative.useMutation({ onSuccess: alternative => { setTitle(alternative.title); setStoryText(alternative.story); setEditorBlocks(alternative.pageMoments.map((moment, index) => ({ id: `ai-story-${index}-${Date.now()}`, kind: "text", label: `Story moment ${index + 1}`, content: moment }))); } });
  const { data: protectedPreview } = trpc.books.getProtectedPreview.useQuery({ bookId: bookId ?? 1 }, { enabled: Boolean(bookId) });
  const { data: protectedFrame } = trpc.books.protectedPreviewFrame.useQuery({ bookId: bookId ?? 1, page: previewPage }, { enabled: step === 3 && Boolean(bookId) });
  const { data: savedPages = [] } = trpc.collaboration.listPages.useQuery({ bookId: bookId ?? 1 }, { enabled: Boolean(bookId) && (step === 1 || step === 3) && flow !== "occasion" });
  const { data: reusableTemplates = [] } = trpc.collaboration.listTemplates.useQuery(undefined, { enabled: flow !== "occasion" });
  const { data: ownerComments = [] } = trpc.collaboration.listOwnerReviewComments.useQuery({ bookId: bookId ?? 1 }, { enabled: Boolean(bookId) && flow !== "occasion" });
  const reorderPages = trpc.collaboration.reorderPages.useMutation({ onSuccess: () => utils.collaboration.listPages.invalidate() });
  const saveReusableTemplate = trpc.collaboration.saveTemplate.useMutation({ onSuccess: () => utils.collaboration.listTemplates.invalidate() });
  const selectedPage = savedPages.find(page => page.id === selectedPageId);
  const activePageNumber = selectedPage?.pageNumber ?? savedPages.length + 1;

  const buildPayload = () => ({ bookType: type, title, audience: audience as "boy" | "girl" | "both", coverStyle: coverStyle as "canvas" | "leather" | "special", coverColor: coverColor as "ivory" | "navy" | "forest" | "burgundy" | "charcoal", coverDate, printSize: printSize as "A3" | "A4", paperFinish: paperFinish as "matte" | "lustre", coverLayout: coverLayout as "classic" | "photo window" | "type-led", dedication, characterName: flow === "occasion" ? characterName || undefined : undefined, characterLook: flow === "occasion" ? characterLook as "freckles" | "curls" | "braids" | "glasses" | "adventurer" : undefined });
  const ensureBook = async () => { if (bookId) { await updateBook.mutateAsync({ bookId, ...buildPayload() }); return bookId; } const created = await createBook.mutateAsync(buildPayload()); setBookId(created.id); return created.id; };
  const saveCurrentPage = async () => { if (!editorBlocks.length) return; const id = await ensureBook(); const content = JSON.stringify({ blocks: editorBlocks, story: flow === "storybook" ? storyText : undefined, imageNames: uploadedNames, placement: pageLayout }); if (selectedPageId) await updatePage.mutateAsync({ bookId: id, pageId: selectedPageId, layout: pageLayout as "full image" | "two-up" | "story spread" | "collage" | "comic", content }); else await addPage.mutateAsync({ bookId: id, layout: pageLayout as "full image" | "two-up" | "story spread" | "collage" | "comic", content }); setSelectedPageId(null); setEditorBlocks([]); setStoryText(""); await utils.collaboration.listPages.invalidate({ bookId: id }); };
  const next = async () => { if (step === 1 && flow !== "occasion") await saveCurrentPage(); else if (step >= 1) await ensureBook(); setStep(s => Math.min(s + 1, steps.length - 1)); };
  const onFiles = async (event: ChangeEvent<HTMLInputElement>, assetKind: "photo" | "illustration" | "child reference") => { const files = Array.from(event.target.files ?? []); if (!files.length) return; const id = await ensureBook(); const addedNames: string[] = []; const added: Array<{ name: string; assetId: number }> = []; event.target.value = ""; for (const file of files) { const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Unable to read image.")); reader.readAsDataURL(file); }); try { const saved = await upload.mutateAsync({ bookId: id, fileName: file.name, mimeType: file.type as "image/jpeg" | "image/png" | "image/webp", assetKind, dataUrl }); addedNames.push(file.name); added.push({ name: file.name, assetId: saved.assetId }); } catch (error) { toast.error(`${file.name} wasn't added`, { description: error instanceof Error && error.message && !error.message.trim().startsWith("[") ? error.message : "Check that it's a JPEG, PNG or WebP under 5 MB, then try again." }); } } setUploadedNames(previous => [...previous, ...addedNames]); if (addedNames.length) utils.books.getProtectedPreview.invalidate({ bookId: id }); if (flow !== "occasion") setEditorBlocks(previous => [...previous, ...added.map(({ name, assetId }, index) => ({ id: `${Date.now()}-${index}-${name}`, kind: "image" as const, label: name, content: "", assetId }))]); };
  const generateStory = async () => { const id = await ensureBook(); await suggestStory.mutateAsync({ bookId: id, theme: storyTheme as "bedtime" | "adventure" | "friendship" | "family celebration" | "new beginnings", photoNotes, characterName: characterName || undefined, storyStart: storyText || undefined }); await utils.books.listStoryAlternatives.invalidate({ bookId: id }); };
  const changePolishQuality = async (enabled: boolean) => { const id = await ensureBook(); await setFinalPolishQuality.mutateAsync({ bookId: id, enabled }); };
  const polishStory = async () => { const id = await ensureBook(); await finalPolish.mutateAsync({ bookId: id, story: storyText, focus: "flow" }); };
  const chooseAlternative = async (alternativeId: number) => { const id = await ensureBook(); await applyStoryAlternative.mutateAsync({ bookId: id, alternativeId }); };
  const saveAsReusableTemplate = async (name: string) => { if (!editorBlocks.length) return; await saveReusableTemplate.mutateAsync({ name, layout: pageLayout as "full image" | "two-up" | "story spread" | "collage" | "comic", blocks: editorBlocks }); };
  const selectSavedPage = (page: SavedBookPage) => { setSelectedPageId(page.id); try { const content = JSON.parse(page.content) as { blocks?: EditorBlock[]; story?: string; placement?: string }; setEditorBlocks(content.blocks ?? []); setStoryText(content.story ?? ""); setPageLayout(content.placement ?? page.layout); } catch { setEditorBlocks([]); setStoryText(""); setPageLayout(page.layout); } };
  const submit = async () => {
    try {
      const id = await ensureBook();
      await submitOrder.mutateAsync({ bookId: id });
      utils.books.list.invalidate();
      toast.success("Sent to the print desk", { description: "They'll check it before printing. Follow its progress on your shelf." });
      setLocation("/my-books");
    } catch (error) {
      toast.error("The book wasn't sent", { description: error instanceof Error && error.message && !error.message.trim().startsWith("[") ? error.message : "Check your connection and try again." });
    }
  };
  const sampleTitles = ["The year we loved", "A story for you", "A book made just for you"];
  const pageHasSampleText = (content: string) => { try { const blocks = (JSON.parse(content) as { blocks?: EditorBlock[] }).blocks ?? []; return blocks.length === 0 || blocks.some(block => block.kind === "text" && (!block.content.trim() || block.content === "Add a few words for this page…")); } catch { return false; } };
  const openComments = ownerComments.filter(comment => !comment.resolvedAt);
  const bookAssets = protectedPreview?.assets ?? [];
  // Low-resolution pictures on saved pages. Warnings only: they never stop the book.
  const resolutionChecks: BookCheck[] = flow === "occasion" ? [] : savedPages.flatMap(page => {
    let content: { blocks?: EditorBlock[]; placement?: string } = {};
    try { content = JSON.parse(page.content); } catch { return []; }
    const layout = content.placement ?? page.layout;
    return (content.blocks ?? []).flatMap(block => {
      const warning = blockResolutionWarning(block, bookAssets, printSize as "A4" | "A3", layout);
      if (!warning) return [];
      const lowered = warning.summary.charAt(0).toLowerCase() + warning.summary.slice(1);
      return [{ id: `resolution-${page.id}-${block.id}`, level: "warn", text: `Page ${page.pageNumber}: "${block.label}" ${lowered}. ${warning.fix}`, fixLabel: `Open page ${page.pageNumber}`, fix: () => { setStep(1); selectSavedPage(page); } } as BookCheck];
    });
  });
  const bookChecks: BookCheck[] = [
    ...(flow === "occasion"
      ? [{ id: "name", level: characterName.trim() ? "ok" : "stop", text: characterName.trim() ? `The story is about ${characterName.trim()}.` : "The main character needs a name before the book can be written.", fixLabel: "Add a name", fix: () => setStep(1) } as BookCheck]
      : [{ id: "pages", level: savedPages.length ? "ok" : "stop", text: savedPages.length ? `${savedPages.length} saved page${savedPages.length === 1 ? "" : "s"}.` : "No pages saved yet. Save at least one page before sending.", fixLabel: "Add pages", fix: () => setStep(1) } as BookCheck,
        ...savedPages.filter(page => pageHasSampleText(page.content)).map(page => ({ id: `page-${page.id}`, level: "warn", text: `Page ${page.pageNumber} still has empty or sample text. It will print as it is.`, fixLabel: `Open page ${page.pageNumber}`, fix: () => { setStep(1); selectSavedPage(page); } }) as BookCheck),
        ...resolutionChecks]),
    { id: "title", level: sampleTitles.includes(title.trim()) ? "warn" : "ok", text: sampleTitles.includes(title.trim()) ? `The cover still says the sample title, "${title.trim()}".` : `The cover says "${title.trim()}".`, fixLabel: "Change the title", fix: () => setStep(2) },
    { id: "dedication", level: "ok", text: dedication.trim() ? "The dedication page is filled in." : "No dedication page. That's fine; it's optional." },
    ...(openComments.length ? [{ id: "comments", level: "warn", text: `${openComments.length} family comment${openComments.length === 1 ? " hasn't" : "s haven't"} been marked done.`, fixLabel: "Read comments", fix: () => setStep(1) } as BookCheck] : []),
  ];
  const blocked = bookChecks.some(check => check.level === "stop");


  if (!isAuthenticated) return <div className="min-h-screen bg-[#FBF6ED] px-6 py-16"><div className="mx-auto grid max-w-3xl items-center gap-10 sm:grid-cols-[auto_minmax(0,1fr)]"><div className="shelf mx-auto flex h-[230px] w-[200px] items-end justify-center pb-1"><Book3D title="A little book" cloth="dustyBlue" finish="canvas" width={130} thickness={22} /></div><div><h1 className="font-display text-4xl font-semibold text-[#33251C]">Sign in to start your book</h1><p className="mt-4 max-w-[46ch] leading-7 text-[#6A5546]">Your pages and uploads are saved to your account, so only you and the people you invite can open them.</p><div className="mt-7 flex flex-wrap items-center gap-5"><button className="rounded-full bg-[#2E4254] px-6 py-3 font-semibold text-[#F4ECDF] hover:bg-[#3B536A]" onClick={() => startLogin()}>Sign in with Google</button><button className="text-sm font-medium text-[#4E3B2E] underline underline-offset-4" onClick={() => setLocation("/")}>Back to home</button></div></div></div></div>;

  if (requestedBookId && (loadingOwnBooks || (resumedBook && !ready))) return <div className="grid min-h-screen place-items-center bg-[#FBF6ED] text-[#6A5546]" aria-busy="true">Opening your book…</div>;
  if (requestedBookId && !resumedBook) return <BookNotice title="This book isn't on your shelf" text="It may have been deleted, or it belongs to someone else. Books shared with you are under Shared with me." />;
  if (resumedBook && (resumedBook.status === "submitted" || resumedBook.status === "in production")) return <BookNotice title={`${resumedBook.title} is with the print desk`} text="They're checking it before printing, so it can't be changed now. Its progress shows on your shelf." book={{ title: resumedBook.title, coverStyle: resumedBook.coverStyle ?? "canvas", coverColor: resumedBook.coverColor ?? "ivory" }} />;

  return <div className="min-h-screen bg-[#FBF6ED]"><header className="border-b border-[#ECDDCB] bg-[#FBF6ED]/90 backdrop-blur"><div className="container flex h-18 items-center justify-between py-4"><button onClick={() => setLocation("/")} className="flex items-center gap-2 text-sm font-semibold text-[#4E3B2E]"><ArrowLeft className="h-4 w-4" /> Memorybook Studio</button><div className="hidden text-sm text-[#6A5546] sm:block">{flow === "album" ? "Photo album" : flow === "storybook" ? "Children's storybook" : "Occasion book"}</div><button onClick={() => setLocation("/my-books")} className="text-sm font-semibold text-[#2E4254]">My books</button></div></header>
    <main className="container grid gap-9 py-9 lg:grid-cols-[1fr_350px]"><section><div className="mb-8 flex flex-wrap items-center gap-2">{steps.map((label, index) => <div key={label} className="flex items-center gap-2"><span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${index <= step ? "bg-[#2E4254] text-white" : "bg-[#EADDCB] text-[#6A5546]"}`}>{index < step ? <Check className="h-4 w-4" /> : index + 1}</span><span className={`text-sm ${index === step ? "font-semibold text-[#33251C]" : "text-[#987F6B]"}`}>{label}</span>{index < steps.length - 1 ? <span className="mx-1 h-px w-5 bg-[#DCCBB8]" /> : null}</div>)}</div>
      <div className="rounded-[1.8rem] border border-[#EBDEC9] bg-white/70 p-6 sm:p-8 soft-shadow">
        {step === 0 && flow === "album" ? <div><StepHeading eyebrow="Photo album" title="Choose a cover" text="Pick a cover now. You can change it, the colour and the size any time before you send the book." /><div className="mt-7 grid gap-4 sm:grid-cols-3">{["canvas", "leather", "special"].map(style => <ChoiceCard key={style} selected={coverStyle === style} onClick={() => setCoverStyle(style)} cloth={clothFor(coverColor)} title={style} description={style === "canvas" ? "Soft, tactile and easygoing." : style === "leather" ? "Classic with a lasting finish." : "A celebratory keepsake edition."} />)}</div><div className="mt-8 grid gap-7 md:grid-cols-2"><Selector label="Traditional cover colour" value={coverColor} onChange={setCoverColor} options={["ivory", "navy", "forest", "burgundy", "charcoal"]} /><Selector label="Print size" value={printSize} onChange={setPrintSize} options={["A4", "A3"]} /></div></div> : null}
        {step === 0 && flow === "storybook" ? <div><StepHeading eyebrow="Children's storybook" title="Write down the story" text="Type the story the way your child tells it, or paste it in. Their drawings go on the pages next." /><div className="mt-7 grid gap-5 sm:grid-cols-2"><Selector label="Story theme" value={storyTheme} onChange={setStoryTheme} options={["bedtime", "adventure", "friendship", "family celebration", "new beginnings"]} /><div><Label htmlFor="photo-notes" className="text-sm font-semibold text-[#33251C]">What is happening in the pictures?</Label><Input id="photo-notes" value={photoNotes} onChange={event => setPhotoNotes(event.target.value)} placeholder="A child, a yellow kite and grandmother…" className="mt-2 h-12 rounded-xl border-[#DDC9B2] bg-[#FFFDF8]" /></div></div><div className="mt-4 rounded-xl bg-[#F7E8DA] p-4 text-sm leading-6 text-[#705546]"><WandSparkles className="mr-1 inline h-4 w-4 text-[#2E4254]" />AI uses your chosen theme and guardian-provided picture notes. It does not receive or expose raw private image files.</div><Button type="button" onClick={generateStory} disabled={suggestStory.isPending} className="mt-4 rounded-full bg-[#7B9275] hover:bg-[#637C60]">{suggestStory.isPending ? "Creating a suggestion…" : storyAlternatives.length ? "Generate another version" : "Suggest a story"}<WandSparkles className="ml-1 h-4 w-4" /></Button>{storyAlternatives.length ? <div className="mt-5 rounded-2xl border border-[#DCC7B1] bg-[#FFFDF8] p-4"><div className="flex items-center justify-between"><p className="font-semibold text-[#5C4031]">Compare saved story ideas</p><span className="rounded-full bg-[#E8EFE2] px-2 py-1 text-xs text-[#526752]">{storyAlternatives.length} saved</span></div><div className="mt-3 grid gap-3">{storyAlternatives.map((alternative, index) => <article key={alternative.id} className="rounded-xl border border-[#EADBC8] bg-white p-3"><p className="font-display text-lg text-[#33251C]">{alternative.title}</p><p className="mt-1 line-clamp-2 text-sm leading-5 text-[#6A5546]">{alternative.story}</p><div className="mt-3 flex items-center justify-between"><span className="text-xs capitalize text-[#9B7A64]">{alternative.theme}</span><Button type="button" size="sm" variant="outline" onClick={() => chooseAlternative(alternative.id)} disabled={applyStoryAlternative.isPending} className="rounded-full border-[#D8BA9F]">{applyStoryAlternative.isPending ? "Applying…" : `Use idea ${index + 1}`}</Button></div></article>)}</div></div> : null}<Label htmlFor="story" className="mt-7 block text-sm font-semibold text-[#33251C]">Your story opening</Label><Textarea id="story" value={storyText} onChange={event => setStoryText(event.target.value)} placeholder="Once upon a time…" className="mt-2 min-h-56 rounded-2xl border-[#DDC9B2] bg-[#FFFDF8] p-4 leading-7" /><div className="mt-4 rounded-2xl border border-[#D7E3D1] bg-[#F2F7EE] p-4"><div className="flex items-start justify-between gap-4"><div><p className="font-semibold text-[#536B51]">High-quality final polish</p><p className="mt-1 text-xs leading-5 text-[#6E816B]">Uses a stronger model only when you ask Liv to refine your final story. It uses 3 request credits instead of 1.</p></div><Switch checked={aiUsage?.highQualityFinalPolish ?? false} onCheckedChange={changePolishQuality} disabled={setFinalPolishQuality.isPending} aria-label="Use high-quality model for final story polish" /></div><div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#D7E3D1] pt-3"><span className="text-xs text-[#6E816B]">{aiUsage ? `${aiUsage.remaining} monthly AI request credits left` : "Loading AI quota…"}</span><Button type="button" size="sm" variant="outline" onClick={polishStory} disabled={!storyText.trim() || finalPolish.isPending} className="rounded-full border-[#B5C9AE] text-[#536B51]">{finalPolish.isPending ? "Polishing…" : "Polish this story"}<WandSparkles className="ml-1 h-3.5 w-3.5" /></Button></div></div><p className="mt-3 text-xs leading-5 text-[#6A5546]"><FileText className="mr-1 inline h-3.5 w-3.5" />Tip: type out a page from the handwritten story now. You can add more pages after saving the draft.</p></div> : null}
        {step === 0 && flow === "occasion" ? <div><StepHeading eyebrow="Occasion book" title="What are we celebrating?" text="Pick the occasion. You can change the name, the words and the dedication afterwards." /><div className="mt-7 grid gap-3 sm:grid-cols-2">{occasionOptions.map(option => <button key={option.value} onClick={() => setOccasion(option.value)} className={`rounded-2xl border p-4 text-left transition ${occasion === option.value ? "border-[#2E4254] ring-2 ring-[#B9C9D8]" : "border-transparent hover:border-[#D5C1AA]"} ${option.tint}`}><span className="font-display text-xl capitalize text-[#543A2C]">{option.label}</span><span className="mt-1 block text-sm leading-5 text-[#6E594D]">{option.description}</span></button>)}</div><div className="mt-7"><Label className="text-sm font-semibold text-[#33251C]">For whom?</Label><RadioGroup value={audience} onValueChange={setAudience} className="mt-3 flex gap-3">{["boy", "girl", "both"].map(value => <label key={value} className={`flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm capitalize ${audience === value ? "border-[#2E4254] bg-[#EAF0F5]" : "border-[#DDC9B2] bg-white"}`}><RadioGroupItem value={value} />{value}</label>)}</RadioGroup></div></div> : null}
        {step === 1 ? <div><StepHeading eyebrow={flow === "album" ? "Photos" : flow === "storybook" ? "Artwork" : "Character"} title={flow === "album" ? "Add your photos" : flow === "storybook" ? "Add their drawings" : "Make the main character"} text={flow === "album" ? "Add photos, then lay them out one page at a time. Save each page as you go, and drag the thumbnails to change the order." : flow === "storybook" ? "Photograph or scan their drawings, then put each one on a page with the words that go with it." : "Tell us who the story is about. A photo of them is optional and only helps the artist; it isn't printed."} />{flow === "occasion" ? <div className="mt-7 grid gap-6 sm:grid-cols-2"><div><Label htmlFor="name" className="text-sm font-semibold text-[#33251C]">Character name</Label><Input id="name" value={characterName} onChange={event => setCharacterName(event.target.value)} placeholder="e.g. Ama, Theo, Kofi" className="mt-2 h-12 rounded-xl border-[#DDC9B2] bg-[#FFFDF8]" /></div><Selector label="One detail to draw them with" value={characterLook} onChange={setCharacterLook} options={["freckles", "curls", "braids", "glasses", "adventurer"]} /></div> : null}{flow === "album" ? <div className="mt-7"><Selector label="Arrange this photo spread" value={pageLayout} onChange={setPageLayout} options={["two-up", "full image", "collage", "comic"]} /></div> : null}{flow === "storybook" ? <div className="mt-7"><Selector label="Artwork placement" value={pageLayout} onChange={setPageLayout} options={["story spread", "full image", "collage", "comic"]} /></div> : null}<UploadPanel label={flow === "album" ? "Add photos" : flow === "storybook" ? "Add drawings" : "Photo for the artist (optional)"} helper="JPEG, PNG or WebP, up to 5 MB each. Files are encrypted before they're stored." tips={flow === "storybook" ? drawingTips : undefined} names={uploadedNames} isLoading={upload.isPending} onChange={event => onFiles(event, flow === "album" ? "photo" : flow === "storybook" ? "illustration" : "child reference")} multiple={flow !== "occasion"} />{flow !== "occasion" ? <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1fr)_245px]"><PageEditor blocks={editorBlocks} onChange={setEditorBlocks} template={pageLayout as "two-up" | "full image" | "collage" | "comic" | "story spread"} onTemplateChange={setPageLayout} reusableTemplates={reusableTemplates} onApplyReusable={template => { setPageLayout(template.layout); setEditorBlocks(template.blocks as EditorBlock[]); }} onSaveReusable={saveAsReusableTemplate} savingReusable={saveReusableTemplate.isPending} bookType={flow === "album" ? "photo album" : "children's storybook"} pageNumber={activePageNumber} familyComments={ownerComments.filter(comment => comment.pageNumber === activePageNumber && !comment.resolvedAt).map(comment => comment.comment)} assets={bookAssets} printSize={printSize as "A4" | "A3"} /><div className="space-y-5"><PageThumbnailSidebar pages={savedPages} selectedPageId={selectedPageId} onSelectPage={selectSavedPage} onSaveCurrent={saveCurrentPage} saving={addPage.isPending || updatePage.isPending} onReorder={pages => { if (bookId) reorderPages.mutate({ bookId, orderedPageIds: pages.map(page => page.id) }); }} />{bookId ? <FamilyFeedbackPanel bookId={bookId} /> : null}</div></div> : null}</div> : null}
        {step === 2 ? <div><StepHeading eyebrow="Cover and dedication" title="Title, dedication and cover" text="The title and cover date go on the front. The dedication is the first page inside." /><div className="mt-7 grid gap-6 sm:grid-cols-2"><div><Label htmlFor="title" className="text-sm font-semibold text-[#33251C]">Book title</Label><Input id="title" value={title} onChange={event => setTitle(event.target.value)} className="mt-2 h-12 rounded-xl border-[#DDC9B2] bg-[#FFFDF8]" /></div><div><Label htmlFor="cover-date" className="text-sm font-semibold text-[#33251C]">Cover date</Label><Input id="cover-date" value={coverDate} onChange={event => setCoverDate(event.target.value)} placeholder="e.g. July 2026" className="mt-2 h-12 rounded-xl border-[#DDC9B2] bg-[#FFFDF8]" /></div><Selector label="Title page layout" value={coverLayout} onChange={setCoverLayout} options={["classic", "photo window", "type-led"]} /><Selector label="Paper finish" value={paperFinish} onChange={setPaperFinish} options={["matte", "lustre"]} /></div><div className="mt-6 flex items-baseline justify-between gap-3"><Label htmlFor="dedication" className="text-sm font-semibold text-[#33251C]">Dedication page (optional)</Label><span id="dedication-count" className={`text-xs ${dedication.length > 250 ? "text-[#8A3B3B]" : "text-[#6A5546]"}`}>{280 - dedication.length} characters left</span></div><Textarea id="dedication" value={dedication} maxLength={280} aria-describedby="dedication-count" onChange={event => setDedication(event.target.value)} placeholder="For Maya, who drew every page. Love, Mum and Dad, 2026" className="mt-2 min-h-28 rounded-2xl border-[#DDC9B2] bg-[#FFFDF8]" /><div className="mt-6 rounded-2xl bg-[#E9F0E3] p-4 text-sm leading-6 text-[#526752]"><Palette className="mr-2 inline h-4 w-4" />You can change all of this from your shelf until the book goes to the print desk.</div></div> : null}
        {step === 3 ? <PreviewStep title={title} coverStyle={coverStyle} coverColor={coverColor} characterName={characterName} printSize={printSize} dedication={dedication} uploadedNames={uploadedNames} preview={protectedPreview} frame={protectedFrame} onPrevious={() => setPreviewPage(page => Math.max(1, page - 1))} onNext={() => setPreviewPage(page => Math.min(protectedFrame?.pageCount ?? 2, page + 1))} onSubmit={submit} saving={submitOrder.isPending || updateBook.isPending || createBook.isPending} checks={bookChecks} blocked={blocked} confirmed={checkedEveryPage} onConfirm={setCheckedEveryPage} /> : null}
        {step < 3 ? <div className="mt-10 flex items-center justify-between border-t border-[#EFE3D3] pt-6"><Button variant="ghost" onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step === 0} className="rounded-full">Back</Button><Button onClick={next} disabled={createBook.isPending || updateBook.isPending || addPage.isPending} className="rounded-full bg-[#2E4254] px-5 hover:bg-[#3B536A]">{step === 2 ? "Check the preview" : "Continue"}<ArrowRight className="ml-1 h-4 w-4" /></Button></div> : null}
      </div></section>
      <aside className="lg:pt-16"><div className="sticky top-6 rounded-[1.8rem] bg-[#F0E1D1] p-6"><p className="text-sm font-semibold text-[#6A5546]">Your book</p><div className="mt-5"><CoverMock title={title} coverStyle={coverStyle} coverColor={coverColor} characterName={characterName} protectedPreview={step === steps.length - 1} /></div><dl className="mt-6 space-y-3 text-sm"><div className="flex justify-between gap-3"><dt className="text-[#6A5546]">Format</dt><dd className="font-semibold text-[#33251C]">{bookTypeLabel(type)}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#6A5546]">Print</dt><dd className="font-semibold text-[#33251C]">{printSize}</dd></div><div className="flex justify-between gap-3"><dt className="text-[#6A5546]">{flow === "storybook" ? "Drawings and photos" : "Photos"}</dt><dd className="font-semibold text-[#33251C]">{protectedPreview?.assets.length ?? uploadedNames.length}</dd></div></dl><div className="mt-6 border-t border-[#DDC5AE] pt-5 text-xs leading-5 text-[#735D4D]"><LockKeyhole className="mr-1 inline h-3.5 w-3.5" />Previews carry a watermark. Your original files are never sent to the browser.</div></div></aside>
    </main></div>;
}

function StepHeading({ title, text }: { eyebrow?: string; title: string; text: string }) { return <><h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] font-semibold leading-tight tracking-[-.02em] text-[#33251C]">{title}</h1><p className="mt-3 max-w-2xl leading-7 text-[#6A5546]">{text}</p></>; }
function ChoiceCard({ selected, onClick, title, description, cloth = "forest" }: { selected: boolean; onClick: () => void; title: string; description: string; cloth?: ReturnType<typeof clothFor> }) { return <button onClick={onClick} className={`rounded-2xl border p-4 text-left transition ${selected ? "border-[#2E4254] bg-[#EAF0F5] ring-2 ring-[#C9D6E2]" : "border-[#E5D6C5] bg-[#FFFDF9] hover:border-[#CFAF95]"}`}><div className="mb-5 flex h-28 items-end"><Book3D title="" cloth={cloth} finish={finishFor(title)} width={62} thickness={12} turn={-8} /></div><p className="font-display text-xl capitalize text-[#33251C]">{title}</p><p className="mt-1 text-sm leading-5 text-[#6A5546]">{description}</p></button>; }
function Selector({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) { return <div><Label className="text-sm font-semibold text-[#33251C]">{label}</Label><Select value={value} onValueChange={onChange}><SelectTrigger className="mt-2 h-12 rounded-xl border-[#DDC9B2] bg-[#FFFDF8] capitalize"><SelectValue /></SelectTrigger><SelectContent>{options.map(option => <SelectItem key={option} value={option} className="capitalize">{option}</SelectItem>)}</SelectContent></Select></div>; }
function UploadPanel({ label, helper, names, onChange, multiple, isLoading, tips }: { label: string; helper: string; names: string[]; onChange: (event: ChangeEvent<HTMLInputElement>) => void; multiple: boolean; isLoading: boolean; tips?: string[] }) { return <div className="mt-7"><Label className="text-sm font-semibold text-[#33251C]">{label}</Label>{tips ? <div className="mt-2 rounded-2xl bg-[#F4ECDF] p-4"><p className="text-sm font-semibold text-[#3B2A20]">For a sharp, true-colour drawing</p><ul className="mt-2 grid gap-1.5 text-sm leading-6 text-[#4E3B2E] sm:grid-cols-2">{tips.map(tip => <li key={tip} className="flex gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-[#2E4254]" aria-hidden="true" />{tip}</li>)}</ul></div> : null}<label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBAE91] bg-[#FFFDF8] px-5 py-9 text-center hover:bg-[#FBF1E7]"><input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={onChange} multiple={multiple} /><span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#F1D7C2] text-[#2E4254]"><ImagePlus className="h-5 w-5" /></span><span className="mt-3 font-semibold text-[#674938]">{isLoading ? "Encrypting and saving…" : "Choose files"}</span><span className="mt-1 text-xs text-[#6A5546]">{helper}</span></label>{names.length ? <div className="mt-3 flex flex-wrap gap-2">{names.map(name => <span key={name} className="rounded-full bg-[#E9F0E3] px-3 py-1 text-xs text-[#526752]"><Upload className="mr-1 inline h-3 w-3" />{name}</span>)}</div> : null}</div>; }
type BookCheck = { id: string; level: "ok" | "warn" | "stop"; text: string; fixLabel?: string; fix?: () => void };

const drawingTips = ["Lay it flat, in daylight", "Shoot from straight above, without shadows", "Take it out of any frame or plastic sleeve", "Leave a little table showing around the edge"];

function BookNotice({ title, text, book }: { title: string; text: string; book?: { title: string; coverStyle: string; coverColor: string } }) {
  return <div className="min-h-screen bg-[#FBF6ED] px-6 py-16"><div className="mx-auto grid max-w-3xl items-center gap-10 sm:grid-cols-[auto_minmax(0,1fr)]">{book ? <div className="shelf mx-auto flex h-[230px] w-[200px] items-end justify-center pb-1"><Book3D title={book.title} cloth={clothFor(book.coverColor)} finish={finishFor(book.coverStyle)} width={130} thickness={22} turn={-6} /></div> : null}<div><h1 className="font-display text-[clamp(1.8rem,3.2vw,2.4rem)] font-semibold leading-tight text-[#33251C]">{title}</h1><p className="mt-3 max-w-prose leading-7 text-[#6A5546]">{text}</p><Link href="/my-books" className="mt-7 inline-flex rounded-full bg-[#2E4254] px-5 py-2.5 font-semibold text-[#F4ECDF] hover:bg-[#3B536A]">Back to your shelf</Link></div></div></div>;
}

const checkStyles = { ok: { mark: "bg-[#5E8A62]", label: "Done" }, warn: { mark: "bg-[#C99B42]", label: "Check" }, stop: { mark: "bg-[#8A3B3B]", label: "Needed" } } as const;

function PreviewStep({ frame, onPrevious, onNext, onSubmit, saving, printSize, checks, blocked, confirmed, onConfirm }: { title: string; coverStyle: string; coverColor: string; characterName: string; printSize: string; dedication: string; uploadedNames: string[]; preview?: { pageCount: number; assets: Array<{ id: number }> }; frame?: { page: number; pageCount: number; frameDataUri: string; protection: { serverRenderedWatermark: boolean } }; onPrevious: () => void; onNext: () => void; onSubmit: () => void; saving: boolean; checks: BookCheck[]; blocked: boolean; confirmed: boolean; onConfirm: (value: boolean) => void }) {
  const warnings = checks.filter(check => check.level === "warn").length;
  return <div>
    <StepHeading title="Check the preview" text="Turn every page. The watermark is only on this preview, never on the printed book, and your original photos stay private on our side." />
    <div className="mt-8"><BookPreview3D frame={frame} onPrevious={onPrevious} onNext={onNext} /></div>
    <section aria-labelledby="checks-heading" className="mt-9">
      <h2 id="checks-heading" className="font-display text-2xl font-semibold text-[#33251C]">Check your book</h2>
      <p className="mt-1 text-sm leading-6 text-[#6A5546]">{blocked ? "One thing needs fixing before the book can go to the print desk." : warnings ? `${warnings} thing${warnings === 1 ? "" : "s"} to look at. You can still send the book as it is.` : "Nothing to fix. Read it through once more before you send it."}</p>
      <ul className="mt-4 divide-y divide-[#EFE3D3] border-y border-[#EFE3D3]">
        {checks.map(check => <li key={check.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${checkStyles[check.level].mark}`} aria-hidden="true" />
          <span className="sr-only">{checkStyles[check.level].label}:</span>
          <span className="min-w-0 flex-1 leading-6 text-[#3B2A20]">{check.text}</span>
          {check.level !== "ok" && check.fix ? <button onClick={check.fix} className="font-semibold text-[#2E4254] underline underline-offset-4 hover:text-[#3B536A]">{check.fixLabel}</button> : null}
        </li>)}
      </ul>
    </section>
    <div className="mt-7 rounded-2xl bg-[#EAF0F5] p-5">
      <p className="font-semibold text-[#24364A]">Send to the print desk</p>
      <p className="mt-1 text-sm leading-6 text-[#3B536A]">{printSize}. No payment is taken here. The print desk checks every book before printing, and once it's sent you can't change it.</p>
      <label className="mt-4 flex items-start gap-3 text-sm leading-6 text-[#24364A]"><input type="checkbox" checked={confirmed} disabled={blocked} onChange={event => onConfirm(event.target.checked)} className="mt-1 h-4 w-4 accent-[#2E4254]" />I've turned every page and I'm happy for it to be printed.</label>
      <Button onClick={onSubmit} disabled={saving || blocked || !confirmed} className="mt-4 rounded-full bg-[#2E4254] hover:bg-[#3B536A]">{saving ? "Sending…" : "Send to the print desk"}<BookMarked className="ml-1 h-4 w-4" /></Button>
    </div>
  </div>;
}
