import { useAuth } from "@/_core/hooks/useAuth";
import Book3D, { type BookCloth, type BookFinish } from "@/components/Book3D";
import { startLogin } from "@/const";
import { Link, useLocation } from "wouter";

const shelfBooks: Array<{ flow: string; name: string; line: string; title: string; cloth: BookCloth; finish: BookFinish; width: string; thickness: number }> = [
  { flow: "album", name: "Photo album", line: "Your photos, laid out page by page.", title: "Our first year", cloth: "terracotta", finish: "canvas", width: "clamp(92px, 24vw, 168px)", thickness: 30 },
  { flow: "storybook", name: "Storybook", line: "Their drawings and the story you wrote down.", title: "The kite that flew home", cloth: "sage", finish: "canvas", width: "clamp(84px, 21vw, 148px)", thickness: 18 },
  { flow: "occasion", name: "Occasion book", line: "Ready-made stories with your child as the hero.", title: "Hello, little one", cloth: "dustyBlue", finish: "special", width: "clamp(80px, 20vw, 140px)", thickness: 16 },
];

const occasions: Array<{ id: string; label: string; cloth: BookCloth; height: string; thickness: number }> = [
  { id: "newborn", label: "Newborn", cloth: "ivory", height: "clamp(120px, 26vw, 200px)", thickness: 40 },
  { id: "new sibling", label: "New sibling", cloth: "sage", height: "clamp(132px, 28vw, 220px)", thickness: 46 },
  { id: "big bro/sis", label: "Big bro or sis", cloth: "mustard", height: "clamp(136px, 29vw, 228px)", thickness: 52 },
  { id: "birthday", label: "Birthday", cloth: "terracotta", height: "clamp(116px, 25vw, 190px)", thickness: 42 },
  { id: "bedtime", label: "Bedtime", cloth: "navy", height: "clamp(126px, 27vw, 210px)", thickness: 48 },
];

const steps = [
  { title: "Choose a book and its cover", text: "Photo album, storybook or occasion book. Pick canvas, leather or a special edition, a colour, and A4 or A3." },
  { title: "Bring in photos, drawings or your story", text: "Upload pictures or type out the story your child told you. Files are encrypted as they're stored." },
  { title: "Lay out the pages", text: "Collage, comic or free layouts. Drag pages into order, and undo any change." },
  { title: "Ask the family", text: "Send a review link. Grandparents comment on a specific page; you reply and mark it done. Links expire when you choose." },
  { title: "Check it and send it to print", text: "Turn every page of a watermarked preview, fix anything the checklist flags, then send it to our print desk. They check it again before printing, and your shelf shows where it is." },
];

const finishes: Array<{ finish: BookFinish; cloth: BookCloth; name: string; text: string }> = [
  { finish: "canvas", cloth: "forest", name: "Canvas", text: "Woven cloth with a soft hand. Takes everyday reading well." },
  { finish: "leather", cloth: "burgundy", name: "Leather", text: "Smooth grain that darkens a little with years of use." },
  { finish: "special", cloth: "navy", name: "Special edition", text: "Cloth cover with the title stamped in gold foil." },
];

const coverColours: Array<{ cloth: BookCloth; name: string; hex: string }> = [
  { cloth: "ivory", name: "Ivory", hex: "#E4D2B2" },
  { cloth: "navy", name: "Navy", hex: "#2C415B" },
  { cloth: "forest", name: "Forest", hex: "#3F6150" },
  { cloth: "burgundy", name: "Burgundy", hex: "#6E3341" },
  { cloth: "charcoal", name: "Charcoal", hex: "#3D403F" },
];

export default function Home() {
  const { isAuthenticated, logout } = useAuth();
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-[#FBF6ED] text-[#3B2A20]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2">Skip to content</a>

      {/* The wall and the shelf */}
      <div className="relative overflow-hidden bg-[#2E4254] text-[#F4ECDF]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_78%_10%,rgba(255,226,180,.16),transparent_70%)]" />
        <header className="container relative flex h-20 items-center justify-between gap-4">
          <Link href="/" className="font-display text-xl font-semibold tracking-tight text-[#F8F1E6]">Memorybook Studio</Link>
          <nav aria-label="Main" className="flex items-center gap-5 text-sm font-medium text-[#D9CDBB] sm:gap-7">
            <a href="#how-it-works" className="hidden hover:text-white md:inline">How it works</a>
            <a href="#covers" className="hidden hover:text-white md:inline">Covers</a>
            {isAuthenticated ? <Link href="/my-books" className="hover:text-white">My books</Link> : null}
            {isAuthenticated
              ? <button onClick={logout} className="rounded-full border border-[#8EA0AE]/60 px-4 py-2 text-[#F4ECDF] hover:bg-white/10">Sign out</button>
              : <button onClick={() => startLogin()} className="rounded-full bg-[#F4ECDF] px-4 py-2 font-semibold text-[#2E4254] hover:bg-white">Sign in</button>}
          </nav>
        </header>

        <section className="container relative grid items-end gap-12 pb-24 pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pb-28 lg:pt-16">
          <div className="max-w-xl pb-2 lg:pb-14">
            <h1 className="font-display text-[clamp(2.5rem,6vw,4.6rem)] font-semibold leading-[1.03] tracking-[-.025em] text-[#FBF4E8]">
              Books your family will read until the spine goes soft.
            </h1>
            <p className="mt-6 max-w-[52ch] text-lg leading-8 text-[#D6CBBA]">
              Make a photo album, a storybook from your child's own drawings, or a book for a big day. Lay out the pages, ask the family what they think, then send it to print.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <button onClick={() => setLocation("/create/album")} className="rounded-full bg-[#E8B866] px-6 py-3.5 text-base font-semibold text-[#2B2116] shadow-[0_2px_0_#B8873A] transition hover:bg-[#F0C67C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F4ECDF]">
                Start a photo album
              </button>
              <a href="#occasions" className="text-base font-medium text-[#F4ECDF] underline decoration-[#E8B866] decoration-2 underline-offset-[6px] hover:text-white">See books for big days</a>
            </div>
          </div>

          <div>
            <div className="shelf mx-auto flex max-w-[560px] items-end justify-center gap-[clamp(14px,3vw,32px)] px-2">
              {shelfBooks.map((book, index) => (
                <Link key={book.flow} href={`/create/${book.flow}`} aria-label={`Make ${book.name === "Occasion book" ? "an" : "a"} ${book.name.toLowerCase()}`} className="group rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#E8B866] focus-visible:ring-offset-8 focus-visible:ring-offset-[#2E4254]">
                  <Book3D title={book.title} cloth={book.cloth} finish={book.finish} width={book.width} thickness={book.thickness} turn={index === 0 ? 6 : index === 2 ? -6 : 0} responsive />
                </Link>
              ))}
            </div>
            <ul className="mx-auto mt-10 grid max-w-[600px] grid-cols-3 gap-4 px-2 text-center">
              {shelfBooks.map(book => (
                <li key={book.flow}>
                  <Link href={`/create/${book.flow}`} className="font-display text-base font-semibold text-[#FBF4E8] hover:underline sm:text-lg">{book.name}</Link>
                  <p className="mt-1 hidden text-sm leading-5 text-[#B9AE9F] sm:block">{book.line}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <main id="main">
        {/* Occasions: spines on a shelf */}
        <section id="occasions" className="container scroll-mt-6 py-20 lg:py-28">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:items-end">
            <div className="max-w-md">
              <h2 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-tight tracking-[-.02em] text-[#33251C]">A book for the big days</h2>
              <p className="mt-5 text-lg leading-8 text-[#6A5546]">
                Pick an occasion, give the main character your child's name, and choose how they look. Every word and the dedication are yours to change.
              </p>
            </div>
            <div>
              <div className="shelf flex items-end justify-center gap-[clamp(4px,1vw,10px)] sm:justify-start sm:pl-10">
                {occasions.map(occasion => (
                  <Link key={occasion.id} href={`/create/occasion?occasion=${encodeURIComponent(occasion.id)}`} aria-label={`Make a ${occasion.label.toLowerCase()} book`} className="group rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#B4664A] focus-visible:ring-offset-4">
                    <Book3D title={occasion.label} cloth={occasion.cloth} pose="spine" width={`calc(${occasion.height} / 1.414)`} thickness={occasion.thickness} lean={0} responsive />
                  </Link>
                ))}
              </div>
              <p className="mt-10 text-sm text-[#7D6858] sm:pl-6">Choose a spine to start that book.</p>
            </div>
          </div>
        </section>

        {/* The making of a book: a real sequence */}
        <section id="how-it-works" className="scroll-mt-6 border-y border-[#E6D6C2] bg-[#F4EADC] py-20 lg:py-24">
          <div className="container grid gap-12 lg:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)]">
            <h2 className="max-w-sm font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-tight tracking-[-.02em] text-[#33251C]">How a book comes together</h2>
            <ol className="divide-y divide-[#E0CDB6]">
              {steps.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 py-6 first:pt-0 last:pb-0 sm:grid-cols-[3.5rem_minmax(0,1fr)]">
                  <span className="font-display text-3xl font-semibold leading-none text-[#B4664A] sm:text-4xl" aria-hidden="true">{index + 1}</span>
                  <div>
                    <h3 className="text-lg font-semibold text-[#3B2A20]">{step.title}</h3>
                    <p className="mt-1.5 max-w-[60ch] leading-7 text-[#6A5546]">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Covers and finishes */}
        <section id="covers" className="container scroll-mt-6 py-20 lg:py-28">
          <div className="max-w-2xl">
            <h2 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-tight tracking-[-.02em] text-[#33251C]">Covers you'll want to pick up</h2>
            <p className="mt-5 text-lg leading-8 text-[#6A5546]">Three finishes, five traditional colours, printed at A4 or A3.</p>
          </div>
          <div className="mt-14 grid gap-14 sm:grid-cols-3 sm:gap-8">
            {finishes.map(item => (
              <figure key={item.finish} className="flex flex-col items-center text-center sm:items-start sm:text-left">
                <div className="flex h-[250px] w-full items-end justify-center rounded-[4px] bg-[#EFE4D4] pb-8 pt-6">
                  <Book3D title="Summer at Nana's" cloth={item.cloth} finish={item.finish} width={140} thickness={22} turn={-4} />
                </div>
                <figcaption className="mt-5">
                  <p className="font-display text-xl font-semibold text-[#33251C]">{item.name}</p>
                  <p className="mt-1 max-w-[34ch] leading-6 text-[#6A5546]">{item.text}</p>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#E6D6C2] pt-6">
            <p className="text-sm font-semibold text-[#3B2A20]">Cover colours</p>
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
              {coverColours.map(colour => (
                <li key={colour.cloth} className="flex items-center gap-2 text-sm text-[#6A5546]">
                  <span className="h-4 w-4 rounded-full ring-1 ring-black/10" style={{ backgroundColor: colour.hex }} aria-hidden="true" />
                  {colour.name}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Privacy, stated plainly */}
        <section className="bg-[#2E4254] py-20 text-[#F4ECDF] lg:py-24">
          <div className="container grid gap-10 lg:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)]">
            <h2 className="max-w-sm font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-tight tracking-[-.02em] text-[#FBF4E8]">Private until you share it</h2>
            <ul className="grid gap-6 sm:grid-cols-2">
              <li><p className="font-semibold text-white">Encrypted uploads</p><p className="mt-1.5 leading-7 text-[#C9BEAE]">Photos and drawings are encrypted before they're stored.</p></li>
              <li><p className="font-semibold text-white">Watermarked previews</p><p className="mt-1.5 leading-7 text-[#C9BEAE]">Previews and proofs are drawn on our server with a watermark. Your original files never reach the browser.</p></li>
              <li><p className="font-semibold text-white">Review links you control</p><p className="mt-1.5 leading-7 text-[#C9BEAE]">Family links stop working when they expire or when you switch them off.</p></li>
              <li><p className="font-semibold text-white">No ads, no trackers</p><p className="mt-1.5 leading-7 text-[#C9BEAE]">There are no advertising or analytics scripts on this site, and nothing you make is public.</p></li>
              <li><p className="font-semibold text-white">Photos never go to AI</p><p className="mt-1.5 leading-7 text-[#C9BEAE]">Liv, the writing helper, only sees the words you ask it about. Your photos and your child's drawings are never sent to it.</p></li>
              <li><p className="font-semibold text-white">A note on screenshots</p><p className="mt-1.5 leading-7 text-[#C9BEAE]">No website can stop a screenshot, so share review links only with people you trust.</p></li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="container flex flex-col gap-3 py-8 text-sm text-[#7D6858] sm:flex-row sm:items-center sm:justify-between">
        <span className="font-display font-semibold text-[#3B2A20]">Memorybook Studio</span>
        <span>No payment is taken online. Orders go to our print desk for review.</span>
      </footer>
    </div>
  );
}
