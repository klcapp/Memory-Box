import { useAuth } from "@/_core/hooks/useAuth";
import Book3D, { clothFor, finishFor } from "@/components/Book3D";
import BookReader, { readMadePage, withPageWords, type ReaderPage } from "@/components/BookReader";
import { blockResolutionWarning } from "@/components/PageEditor";
import StoryCharacter, { SKIN_TONES, type CharacterLook } from "@/components/StoryCharacter";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { templatesFor, type BookFlow } from "@shared/bookTemplates";
import type { PrintSize } from "@shared/printResolution";
import { ArrowLeft, Check, ImagePlus, LockKeyhole, Upload } from "lucide-react";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Link, useLocation, useRoute } from "wouter";

const occasionOptions = [
  { value: "newborn", label: "New baby" },
  { value: "new sibling", label: "New sibling" },
  { value: "big bro/sis", label: "Big brother or sister" },
  { value: "birthday", label: "Birthday" },
  { value: "bedtime", label: "Bedtime" },
] as const;
type Occasion = typeof occasionOptions[number]["value"];
const looks: CharacterLook[] = ["curls", "braids", "freckles", "glasses", "adventurer"];
const SAMPLE_TITLE = "A book made just for you";
const steps = ["Who's it for", "Make it theirs", "Read it"];
const flowLabel: Record<BookFlow, string> = { album: "Photo album", storybook: "Storybook", occasion: "Occasion book" };
type Check = { id: string; level: "ok" | "warn" | "stop"; text: string; fixLabel?: string; fix?: () => void };

function friendly(error: unknown, fallback: string) {
  return error instanceof Error && error.message && !error.message.trim().startsWith("[") ? error.message : fallback;
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={selected} onClick={onClick} className={`rounded-full border-2 px-4 py-2 text-sm font-semibold capitalize ${selected ? "border-[#1F2A5C] bg-[#1F2A5C] text-white" : "border-[#1F2A5C]/20 bg-white text-[#1F2A5C] hover:border-[#1F2A5C]"}`}>{children}</button>;
}

export default function MakeBook() {
  const [, params] = useRoute("/create/:flow");
  const flow: BookFlow = (["album", "storybook", "occasion"].includes(params?.flow ?? "") ? params!.flow : "album") as BookFlow;
  const query = useMemo(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search), []);
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();

  const [step, setStep] = useState(0);
  const [bookId, setBookId] = useState<number | null>(null);
  const [name, setName] = useState(query.get("name")?.slice(0, 60) ?? "");
  const [age, setAge] = useState("");
  const [look, setLook] = useState<CharacterLook>(looks.includes(query.get("look") as CharacterLook) ? query.get("look") as CharacterLook : "curls");
  const [skin, setSkin] = useState(2);
  const [audience, setAudience] = useState<"girl" | "boy" | "both">("both");
  const [occasion, setOccasion] = useState<Occasion>(occasionOptions.some(option => option.value === query.get("occasion")) ? query.get("occasion") as Occasion : "birthday");
  const [templateId, setTemplateId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [dedication, setDedication] = useState("");
  const [title, setTitle] = useState(SAMPLE_TITLE);
  const [coverColor, setCoverColor] = useState("navy");
  const [coverStyle, setCoverStyle] = useState("canvas");
  const [printSize, setPrintSize] = useState<PrintSize>("A4");
  const [uploadedNames, setUploadedNames] = useState<string[]>([]);
  const [busyPageId, setBusyPageId] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [lastMade, setLastMade] = useState<{ aiWritten: boolean; keptPages: number } | null>(null);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);
  const templates = templatesFor(flow, flow === "occasion" ? occasion : undefined);
  useEffect(() => { if (!templates.some(template => template.id === templateId)) setTemplateId(templates[0]?.id ?? ""); }, [templates, templateId]);

  // "?book=12" reopens a saved book from the shelf.
  const requestedBookId = useMemo(() => { const value = Number(query.get("book")); return Number.isInteger(value) && value > 0 ? value : null; }, [query]);
  const { data: ownBooks, isLoading: loadingBooks } = trpc.books.list.useQuery(undefined, { enabled: isAuthenticated && requestedBookId !== null });
  const resumed = requestedBookId ? ownBooks?.find(book => book.id === requestedBookId) : undefined;
  const { data: preview } = trpc.books.getProtectedPreview.useQuery({ bookId: bookId ?? 1 }, { enabled: Boolean(bookId) });
  const { data: pages = [] } = trpc.collaboration.listPages.useQuery({ bookId: bookId ?? 1 }, { enabled: Boolean(bookId) });
  const { data: writing } = trpc.books.writingStatus.useQuery(undefined, { enabled: isAuthenticated });
  const hydrated = useRef(false);
  useEffect(() => {
    if (!resumed || hydrated.current) return;
    hydrated.current = true;
    setBookId(resumed.id);
    setName(resumed.characterName ?? "");
    setAge(resumed.characterAge != null ? String(resumed.characterAge) : "");
    if (resumed.characterLook) setLook(resumed.characterLook as CharacterLook);
    setAudience(resumed.audience);
    if (occasionOptions.some(option => option.value === resumed.bookType)) setOccasion(resumed.bookType as Occasion);
    if (resumed.templateId) setTemplateId(resumed.templateId);
    setDedication(resumed.dedication ?? "");
    setTitle(resumed.title);
    if (resumed.coverColor) setCoverColor(resumed.coverColor);
    if (resumed.coverStyle) setCoverStyle(resumed.coverStyle);
    setPrintSize(resumed.printSize);
    setStep(resumed.templateId ? 2 : 1);
  }, [resumed]);
  // The server personalises a sample title when the book is made; show what it chose.
  useEffect(() => { if (preview?.book.title && title === SAMPLE_TITLE) setTitle(preview.book.title); }, [preview?.book.title, title]);

  const createBook = trpc.books.create.useMutation();
  const updateBook = trpc.books.update.useMutation();
  const makeBook = trpc.books.makeFromTemplate.useMutation();
  const updatePage = trpc.books.updatePage.useMutation();
  const rewritePage = trpc.books.rewritePage.useMutation();
  const submitOrder = trpc.books.submitOrder.useMutation();
  const upload = trpc.assets.upload.useMutation();

  const bookType = flow === "album" ? "photo album" as const : flow === "storybook" ? "children's storybook" as const : occasion;
  const childAge = age.trim() === "" ? null : Math.min(120, Math.max(0, Math.round(Number(age))));
  const payload = () => ({ bookType, title: title.trim() || SAMPLE_TITLE, audience, coverStyle: coverStyle as "canvas" | "leather" | "special", coverColor: coverColor as "ivory" | "navy" | "forest" | "burgundy" | "charcoal", printSize, dedication: dedication.trim() || undefined, characterName: name.trim() || undefined, characterLook: look });
  const ensureBook = async () => {
    if (bookId) { await updateBook.mutateAsync({ bookId, ...payload() }); return bookId; }
    const created = await createBook.mutateAsync(payload());
    setBookId(created.id);
    return created.id;
  };

  const onFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const id = await ensureBook();
    const added: string[] = [];
    for (const file of files) {
      const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Unable to read image.")); reader.readAsDataURL(file); });
      try {
        await upload.mutateAsync({ bookId: id, fileName: file.name, mimeType: file.type as "image/jpeg" | "image/png" | "image/webp", assetKind: flow === "storybook" ? "illustration" : "photo", dataUrl });
        added.push(file.name);
      } catch (error) {
        toast.error(`${file.name} wasn't added`, { description: friendly(error, "Check that it's a JPEG, PNG or WebP under 5 MB, then try again.") });
      }
    }
    setUploadedNames(previous => [...previous, ...added]);
    utils.books.getProtectedPreview.invalidate({ bookId: id });
  };

  const make = async () => {
    try {
      const id = await ensureBook();
      const input = { bookId: id, templateId, characterName: name.trim(), characterAge: childAge, characterLook: look, audience, notes: notes.trim() || undefined };
      let result;
      try {
        result = await makeBook.mutateAsync(input);
      } catch (error) {
        const code = (error as { data?: { code?: string } }).data?.code;
        if (code !== "CONFLICT" || !window.confirm("Start again from this story? The words and pictures on your current pages will be replaced.")) throw error;
        result = await makeBook.mutateAsync({ ...input, replace: true });
      }
      setLastMade({ aiWritten: result.aiWritten, keptPages: result.keptPages });
      await Promise.all([utils.collaboration.listPages.invalidate({ bookId: id }), utils.books.getProtectedPreview.invalidate({ bookId: id }), utils.books.list.invalidate()]);
      setTitle(SAMPLE_TITLE);
      setConfirmed(false);
      setStep(2);
    } catch (error) {
      if ((error as { data?: { code?: string } }).data?.code === "CONFLICT" && /pages/.test(String((error as Error).message))) return;
      toast.error("The book wasn't made", { description: friendly(error, "Check your connection and try again.") });
    }
  };

  const saveWords = async (page: ReaderPage, text: string) => {
    if (!bookId) return false;
    setBusyPageId(page.id);
    try {
      await updatePage.mutateAsync({ bookId, pageId: page.id, layout: page.layout as "full image" | "two-up" | "story spread" | "collage" | "dedication", content: withPageWords(page, text) });
      await utils.collaboration.listPages.invalidate({ bookId });
      return true;
    } catch (error) { toast.error("The words weren't saved", { description: friendly(error, "Your words are still in the box. Try again in a moment.") }); return false; }
    finally { setBusyPageId(null); }
  };
  const rewrite = async (page: ReaderPage) => {
    if (!bookId) return;
    setBusyPageId(page.id);
    try {
      const result = await rewritePage.mutateAsync({ bookId, pageId: page.id, notes: notes.trim() || undefined });
      if (!result.aiWritten) toast("The words stayed the same", { description: "Writing help didn't answer just now. You can change the words yourself." });
      await utils.collaboration.listPages.invalidate({ bookId });
    } catch (error) { toast.error("That page wasn't written again", { description: friendly(error, "Try again in a moment.") }); }
    finally { setBusyPageId(null); }
  };
  const saveTitle = async () => { if (bookId && title.trim()) { try { await updateBook.mutateAsync({ bookId, ...payload() }); utils.books.list.invalidate(); } catch (error) { toast.error("The title wasn't saved", { description: friendly(error, "Try again.") }); } } };
  const send = async () => {
    try {
      const id = await ensureBook();
      await submitOrder.mutateAsync({ bookId: id });
      utils.books.list.invalidate();
      toast.success("Sent to the print desk", { description: "They'll check it before printing. Follow its progress on your shelf." });
      setLocation("/my-books");
    } catch (error) { toast.error("The book wasn't sent", { description: friendly(error, "Check your connection and try again.") }); }
  };

  const assets = preview?.assets ?? [];
  const occasionBook = flow === "occasion";
  const checks: Check[] = [
    pages.length ? { id: "pages", level: "ok", text: `${pages.length} pages, written for ${name.trim() || "your child"}.` } : { id: "pages", level: "stop", text: "The book has no pages yet.", fixLabel: "Make the book", fix: () => setStep(1) },
    ...(occasionBook ? [] : pages.flatMap(page => {
      const made = readMadePage(page as ReaderPage);
      return made.blocks.filter(block => block.kind === "image").flatMap((block, index): Check[] => {
        const goTo = { fixLabel: "Add photos", fix: () => setStep(1) };
        if (!block.assetId) return [];
        const warning = blockResolutionWarning(block, assets, printSize, made.placement);
        return warning ? [{ id: `res-${page.id}-${index}`, level: "warn", text: `Page ${page.pageNumber}: "${block.label}" ${warning.summary.charAt(0).toLowerCase()}${warning.summary.slice(1)}. ${warning.fix}`, ...goTo }] : [];
      });
    })),
    ...(() => {
      if (occasionBook) return [];
      const emptyPages = pages.filter(page => readMadePage(page as ReaderPage).blocks.some(block => block.kind === "image" && !block.assetId)).map(page => page.pageNumber);
      if (!emptyPages.length) return [];
      const list = emptyPages.length === 1 ? `Page ${emptyPages[0]} has` : `Pages ${emptyPages.slice(0, -1).join(", ")} and ${emptyPages.at(-1)} have`;
      return [{ id: "empty", level: "warn", text: `${list} empty picture spaces. They print as blank frames.`, fixLabel: flow === "storybook" ? "Add drawings" : "Add photos", fix: () => setStep(1) } as Check];
    })(),
    ...(lastMade?.keptPages ? [{ id: "kept", level: "warn", text: `${lastMade.keptPages} older page${lastMade.keptPages === 1 ? " is" : "s are"} still at the end of the book.`, fixLabel: "Edit pages", fix: () => bookId && setLocation(`/edit/${flow}?book=${bookId}`) } as Check] : []),
  ];
  const blocked = checks.some(check => check.level === "stop");
  const warnings = checks.filter(check => check.level === "warn").length;

  if (!isAuthenticated) return <div className="story grid min-h-screen place-items-center bg-[#D8ECFF] px-6 text-[#1F2A5C]"><div className="flex max-w-2xl flex-col items-center gap-6 text-center sm:flex-row sm:text-left"><StoryCharacter look={look} name={name || undefined} size={200} /><div><h1 className="font-story text-4xl font-semibold">Sign in to make the book</h1><p className="mt-3 max-w-[44ch] leading-7">Books and uploads are saved to your account, so only you and the people you invite can open them.</p><button onClick={() => startLogin()} className="mt-6 rounded-full bg-[#1F2A5C] px-6 py-3 font-semibold text-white">Sign in</button></div></div></div>;
  if (requestedBookId && loadingBooks) return <div className="grid min-h-screen place-items-center bg-[#FFFDF7] text-[#1F2A5C]" aria-busy="true">Opening your book…</div>;
  if (requestedBookId && !resumed) return <Notice title="This book isn't on your shelf" text="It may have been deleted, or it belongs to someone else. Books shared with you are under Shared with me." />;
  if (resumed && (resumed.status === "submitted" || resumed.status === "in production")) return <Notice title={`${resumed.title} is with the print desk`} text="They're checking it before printing, so it can't be changed now. Its progress shows on your shelf." />;

  const busy = createBook.isPending || updateBook.isPending || makeBook.isPending;
  return <div className="story min-h-screen bg-[#FFFDF7] text-[#1F2A5C]">
    <header className="container flex h-20 items-center justify-between gap-4">
      <Link href="/" className="flex items-center gap-2 font-story text-xl font-semibold"><ArrowLeft className="h-4 w-4" />Memorybook</Link>
      <ol className="hidden items-center gap-2 sm:flex" aria-label="Steps">{steps.map((label, index) => <li key={label} className="flex items-center gap-2"><span className={`grid h-8 w-8 place-items-center rounded-full font-story font-semibold ${index < step ? "bg-[#3A9A6E] text-white" : index === step ? "bg-[#1F2A5C] text-white" : "bg-[#D8ECFF]"}`} aria-hidden="true">{index < step ? <Check className="h-4 w-4" /> : index + 1}</span><span className={index === step ? "font-semibold" : "text-[#4B568C]"} aria-current={index === step ? "step" : undefined}>{label}</span>{index < steps.length - 1 ? <span className="mx-1 h-0.5 w-6 rounded bg-[#1F2A5C]/15" aria-hidden="true" /> : null}</li>)}</ol>
      <Link href="/my-books" className="font-semibold hover:underline">My books</Link>
    </header>

    <main className="container pb-20">
      {step === 0 ? <section className="grid items-center gap-10 rounded-[32px] bg-[#D8ECFF] p-6 sm:p-10 md:grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)]">
        <div>
          <p className="font-semibold text-[#33407A]">{flowLabel[flow]}</p>
          <h1 className="mt-1 font-story text-[clamp(2.2rem,5vw,3.6rem)] font-semibold leading-none">Who's it for?</h1>
          <div className="mt-8 grid gap-5 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <div><label htmlFor="name" className="text-sm font-semibold">First name</label><input id="name" value={name} maxLength={60} onChange={event => setName(event.target.value)} placeholder="e.g. Ama" className="mt-2 h-14 w-full rounded-2xl border-2 border-[#1F2A5C] bg-white px-4 font-story text-2xl outline-none focus-visible:ring-4 focus-visible:ring-[#FFC83D]" /></div>
            <div><label htmlFor="age" className="text-sm font-semibold">Age <span className="font-normal">(optional)</span></label><input id="age" inputMode="numeric" value={age} onChange={event => setAge(event.target.value.replace(/[^0-9]/g, "").slice(0, 3))} className="mt-2 h-14 w-full rounded-2xl border-2 border-[#1F2A5C] bg-white px-4 font-story text-2xl outline-none focus-visible:ring-4 focus-visible:ring-[#FFC83D]" /></div>
          </div>
          {occasionBook ? <fieldset className="mt-6"><legend className="text-sm font-semibold">What's the big day?</legend><div className="mt-2 flex flex-wrap gap-2">{occasionOptions.map(option => <Chip key={option.value} selected={occasion === option.value} onClick={() => setOccasion(option.value)}>{option.label}</Chip>)}</div></fieldset> : null}
          <fieldset className="mt-6"><legend className="text-sm font-semibold">They look a bit like</legend><div className="mt-2 flex flex-wrap gap-2">{looks.map(option => <Chip key={option} selected={look === option} onClick={() => setLook(option)}>{option}</Chip>)}</div></fieldset>
          <fieldset className="mt-5"><legend className="text-sm font-semibold">Skin tone</legend><div className="mt-2 flex flex-wrap gap-2">{SKIN_TONES.map((tone, index) => <button key={tone} type="button" aria-label={`Skin tone ${index + 1}`} aria-pressed={skin === index} onClick={() => setSkin(index)} className={`h-10 w-10 rounded-full border-4 ${skin === index ? "border-[#1F2A5C]" : "border-white"}`} style={{ backgroundColor: tone }} />)}</div></fieldset>
          <fieldset className="mt-5"><legend className="text-sm font-semibold">In the story, call them</legend><div className="mt-2 flex flex-wrap gap-2">{([["girl", "she / her"], ["boy", "he / him"], ["both", "they / them"]] as const).map(([value, label]) => <Chip key={value} selected={audience === value} onClick={() => setAudience(value)}>{label}</Chip>)}</div></fieldset>
          <button type="button" disabled={!name.trim()} onClick={() => setStep(1)} className="mt-9 rounded-full bg-[#1F2A5C] px-7 py-3.5 text-lg font-semibold text-white hover:bg-[#2C3B7A] disabled:opacity-40">Next: make it theirs</button>
          {!name.trim() ? <p className="mt-2 text-sm text-[#33407A]">Add their first name to carry on.</p> : null}
        </div>
        <div className="mx-auto w-[min(300px,75vw)]"><StoryCharacter look={look} skin={skin} name={name || "Your hero"} size={300} label={name.trim() ? `${name.trim()}, the hero of the book` : "The hero of the book"} /></div>
      </section> : null}

      {step === 1 ? <section>
        <h1 className="font-story text-[clamp(2.2rem,5vw,3.4rem)] font-semibold leading-none">Make it {name.trim() ? `${name.trim()}'s` : "theirs"}</h1>
        <h2 className="mt-8 font-story text-2xl font-semibold">Choose a story</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{templates.map((template, index) => <button key={template.id} type="button" aria-pressed={templateId === template.id} onClick={() => setTemplateId(template.id)} className={`rounded-[24px] border-4 p-5 text-left ${templateId === template.id ? "border-[#1F2A5C]" : "border-transparent"} ${["bg-[#FFE7A3]", "bg-[#CFEBDD]", "bg-[#FFD3DF]"][index % 3]}`}><span className="font-story text-2xl font-semibold">{template.title}</span><span className="mt-2 block leading-6">{template.blurb}</span><span className="mt-3 block text-sm font-semibold">{template.pages.length} pages</span></button>)}</div>
        {occasionBook ? null : <div className="mt-10">
          <h2 className="font-story text-2xl font-semibold">{flow === "storybook" ? "Add their drawings" : "Add your photos"}</h2>
          <p className="mt-1 max-w-[60ch] leading-7 text-[#33407A]">{flow === "storybook" ? "Photograph each drawing flat, in daylight. They go into the story in the order you add them, and are never cropped." : "They go into the book in the order you add them. Wide photos get the wide spaces."} JPEG, PNG or WebP, up to 5 MB each, encrypted when stored.</p>
          <label className="mt-4 flex cursor-pointer flex-col items-center rounded-[24px] border-2 border-dashed border-[#1F2A5C]/40 bg-white px-5 py-8 text-center hover:bg-[#EEF5FF]"><input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" multiple onChange={onFiles} /><ImagePlus className="h-7 w-7" aria-hidden="true" /><span className="mt-2 font-semibold">{upload.isPending ? "Encrypting and saving…" : "Choose files"}</span></label>
          {assets.length || uploadedNames.length ? <p className="mt-3 flex flex-wrap gap-2">{(assets.length ? assets.map(asset => asset.fileName) : uploadedNames).map((file, index) => <span key={`${file}-${index}`} className="rounded-full bg-[#CFEBDD] px-3 py-1 text-xs font-semibold"><Upload className="mr-1 inline h-3 w-3" />{file}</span>)}</p> : null}
        </div>}
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div><label htmlFor="notes" className="font-story text-2xl font-semibold">Anything we should know?</label><p className="mt-1 text-sm text-[#33407A]">Optional. A favourite toy, a pet's name, something they love. Used for the words only.</p><textarea id="notes" value={notes} maxLength={600} onChange={event => setNotes(event.target.value)} placeholder="Loves dinosaurs and our dog, Biscuit" className="mt-3 min-h-28 w-full rounded-2xl border-2 border-[#1F2A5C]/25 bg-white p-3 outline-none focus:border-[#1F2A5C]" /></div>
          <div><label htmlFor="dedication" className="font-story text-2xl font-semibold">A message for the first page</label><p className="mt-1 text-sm text-[#33407A]">Optional. Printed just as you write it.</p><textarea id="dedication" value={dedication} maxLength={280} onChange={event => setDedication(event.target.value)} placeholder={`For ${name.trim() || "you"}, with all our love`} className="mt-3 min-h-28 w-full rounded-2xl border-2 border-[#1F2A5C]/25 bg-white p-3 outline-none focus:border-[#1F2A5C]" /></div>
        </div>
        <div className="mt-10 grid items-end gap-6 rounded-[28px] bg-[#EEF5FF] p-6 md:grid-cols-[auto_minmax(0,1fr)]">
          <div className="mx-auto flex h-[210px] items-end"><Book3D title={title === SAMPLE_TITLE ? (name.trim() ? `For ${name.trim()}` : "Your book") : title} cloth={clothFor(coverColor)} finish={finishFor(coverStyle)} width={130} thickness={22} turn={-6} /></div>
          <div className="grid gap-5">
            <fieldset><legend className="text-sm font-semibold">Cover colour</legend><div className="mt-2 flex flex-wrap gap-2">{["navy", "forest", "burgundy", "ivory", "charcoal"].map(color => <Chip key={color} selected={coverColor === color} onClick={() => setCoverColor(color)}>{color}</Chip>)}</div></fieldset>
            <fieldset><legend className="text-sm font-semibold">Finish</legend><div className="mt-2 flex flex-wrap gap-2">{[["canvas", "Canvas"], ["leather", "Leather"], ["special", "Special edition"]].map(([value, label]) => <Chip key={value} selected={coverStyle === value} onClick={() => setCoverStyle(value)}>{label}</Chip>)}</div></fieldset>
            <fieldset><legend className="text-sm font-semibold">Size</legend><div className="mt-2 flex flex-wrap gap-2">{(["A4", "A3"] as const).map(size => <Chip key={size} selected={printSize === size} onClick={() => setPrintSize(size)}>{size}</Chip>)}</div></fieldset>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => setStep(0)} className="rounded-full px-5 py-3 font-semibold hover:bg-[#1F2A5C]/5">Back</button>
          <button type="button" disabled={busy || !templateId || !name.trim()} onClick={make} className="rounded-full bg-[#FFC83D] px-7 py-3.5 text-lg font-semibold text-[#1F2A5C] shadow-[0_3px_0_#1F2A5C] hover:bg-[#FFD566] disabled:opacity-50">{makeBook.isPending ? (name.trim() ? `Writing ${name.trim()}'s book…` : "Writing the book…") : pages.length ? "Make the book again" : "Make my book"}</button>
          {pages.length ? <button type="button" onClick={() => setStep(2)} className="font-semibold underline underline-offset-4">Read the book as it is</button> : null}
        </div>
        <p className="mt-3 text-sm text-[#33407A]">{writing?.aiAvailable ? "The words are written for them by AI from the story you chose. It never sees your photos." : "The words come from the story you chose, with their name in. You can change any of them."}</p>
      </section> : null}

      {step === 2 ? <section className="grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,.65fr)]">
        <div>
          <label htmlFor="book-title" className="text-sm font-semibold">Title on the cover</label>
          <input id="book-title" value={title} maxLength={90} onChange={event => setTitle(event.target.value)} onBlur={saveTitle} className="mt-1 w-full bg-transparent font-story text-[clamp(2rem,4.5vw,3.2rem)] font-semibold leading-tight outline-none focus-visible:rounded-xl focus-visible:ring-4 focus-visible:ring-[#FFC83D]" />
          {lastMade ? <p className="mb-4 mt-1 text-[#33407A]">{lastMade.aiWritten ? `Written for ${name.trim()} by AI from "${templates.find(template => template.id === templateId)?.title ?? "your story"}". Read every page and change anything.` : `Made from "${templates.find(template => template.id === templateId)?.title ?? "your story"}" with ${name.trim()}'s name in. Change any words you like.`}</p> : <div className="mb-4" />}
          {pages.length ? <BookReader pages={pages as ReaderPage[]} assets={assets} printSize={printSize} occasion={occasionBook} aiAvailable={Boolean(writing?.aiAvailable)} onSaveWords={saveWords} onRewrite={rewrite} busyPageId={busyPageId} /> : <p className="rounded-2xl bg-[#EEF5FF] p-6">No pages yet. Go back and press "Make my book".</p>}
          <div className="mt-6 flex flex-wrap gap-4"><button type="button" onClick={() => setStep(1)} className="rounded-full border-2 border-[#1F2A5C] px-5 py-2.5 font-semibold hover:bg-[#1F2A5C] hover:text-white">Change the story or photos</button>{bookId ? <Link href={`/edit/${flow}?book=${bookId}`} className="rounded-full px-5 py-2.5 font-semibold underline underline-offset-4">Edit pages in detail</Link> : null}</div>
        </div>
        <aside className="lg:pt-8">
          <h2 className="font-story text-2xl font-semibold">Before you send it</h2>
          <p className="mt-1 text-sm leading-6 text-[#33407A]">{blocked ? "One thing needs fixing first." : warnings ? `${warnings} thing${warnings === 1 ? "" : "s"} to look at. You can still send the book as it is.` : "Nothing to fix. Read it through once more."}</p>
          <ul className="mt-4 divide-y divide-[#1F2A5C]/10 border-y border-[#1F2A5C]/10">{checks.map(check => <li key={check.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${check.level === "ok" ? "bg-[#3A9A6E]" : check.level === "warn" ? "bg-[#E5A400]" : "bg-[#C0392B]"}`} aria-hidden="true" /><span className="sr-only">{check.level === "ok" ? "Done" : check.level === "warn" ? "Check" : "Needed"}:</span><span className="min-w-0 flex-1 leading-6">{check.text}</span>{check.level !== "ok" && check.fix ? <button type="button" onClick={check.fix} className="font-semibold underline underline-offset-4">{check.fixLabel}</button> : null}</li>)}</ul>
          <div className="mt-6 rounded-[24px] bg-[#D8ECFF] p-5">
            <p className="font-story text-xl font-semibold">Send to the print desk</p>
            <p className="mt-1 text-sm leading-6">{printSize}, {coverStyle === "special" ? "special edition" : coverStyle} cover. No payment is taken here. The print desk checks every book before printing, and once it's sent you can't change it.</p>
            <label className="mt-4 flex items-start gap-3 text-sm leading-6"><input type="checkbox" checked={confirmed} disabled={blocked} onChange={event => setConfirmed(event.target.checked)} className="mt-1 h-4 w-4 accent-[#1F2A5C]" />I've read every page and I'm happy for it to be printed.</label>
            <button type="button" onClick={send} disabled={blocked || !confirmed || submitOrder.isPending} className="mt-4 rounded-full bg-[#1F2A5C] px-6 py-3 font-semibold text-white hover:bg-[#2C3B7A] disabled:opacity-40">{submitOrder.isPending ? "Sending…" : "Send to the print desk"}</button>
          </div>
          <p className="mt-5 flex gap-2 text-xs leading-5 text-[#4B568C]"><LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" />Your photos and drawings stay private and are never sent to the writing help.</p>
        </aside>
      </section> : null}
    </main>
  </div>;
}

function Notice({ title, text }: { title: string; text: string }) {
  return <div className="story grid min-h-screen place-items-center bg-[#FFFDF7] px-6 text-[#1F2A5C]"><div className="max-w-xl"><h1 className="font-story text-4xl font-semibold">{title}</h1><p className="mt-3 leading-7">{text}</p><Link href="/my-books" className="mt-6 inline-flex rounded-full bg-[#1F2A5C] px-5 py-2.5 font-semibold text-white">Back to your shelf</Link></div></div>;
}
