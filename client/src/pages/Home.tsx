import { useAuth } from "@/_core/hooks/useAuth";
import Book3D, { type BookCloth, type BookFinish } from "@/components/Book3D";
import StoryCharacter, { type CharacterLook } from "@/components/StoryCharacter";
import { startLogin } from "@/const";
import { useState } from "react";
import { Link, useLocation } from "wouter";

type Flow = "album" | "storybook" | "occasion";

const books: Array<{ flow: Flow; name: string; promise: string; look: CharacterLook; skin: number; tint: string; ink: string }> = [
  { flow: "storybook", name: "Storybook", promise: "Their drawings become the pictures in a story with them as the hero.", look: "adventurer", skin: 3, tint: "bg-[#FFE7A3]", ink: "text-[#5A3E00]" },
  { flow: "occasion", name: "Occasion book", promise: "A ready-made story for a big day: a birthday, a new baby, bedtime.", look: "braids", skin: 4, tint: "bg-[#FFD3DF]", ink: "text-[#6B1734]" },
  { flow: "album", name: "Photo album", promise: "Your photos, placed for you, with words written for your family.", look: "glasses", skin: 1, tint: "bg-[#CFEBDD]", ink: "text-[#11452F]" },
];

const occasions = [
  { id: "newborn", label: "New baby" },
  { id: "new sibling", label: "New sibling" },
  { id: "big bro/sis", label: "Big brother or sister" },
  { id: "birthday", label: "Birthday" },
  { id: "bedtime", label: "Bedtime" },
];

const looks: CharacterLook[] = ["curls", "braids", "freckles", "glasses", "adventurer"];

const steps = [
  { title: "Who's it for", text: "Their name, their age, and a character that looks like them." },
  { title: "Make it theirs", text: "Pick a story, add photos or their drawings, and write a dedication." },
  { title: "Read it", text: "The book is written for you. Turn every page, change any words, then send it to print." },
];

const finishes: Array<{ finish: BookFinish; cloth: BookCloth; name: string; text: string }> = [
  { finish: "canvas", cloth: "forest", name: "Canvas", text: "Woven cloth with a soft hand. Takes everyday reading well." },
  { finish: "leather", cloth: "burgundy", name: "Leather", text: "Smooth grain that darkens a little with years of use." },
  { finish: "special", cloth: "navy", name: "Special edition", text: "Cloth cover with the title stamped in gold foil." },
];

export default function Home() {
  const { isAuthenticated, logout } = useAuth();
  const [, setLocation] = useLocation();
  const [name, setName] = useState("");
  const [look, setLook] = useState<CharacterLook>("curls");
  const forChild = (flow: Flow, extra = "") => {
    const params = new URLSearchParams(extra);
    if (name.trim()) params.set("name", name.trim());
    params.set("look", look);
    return `/create/${flow}?${params.toString()}`;
  };

  return (
    <div className="story min-h-screen bg-[#FFFDF7] text-[#1F2A5C]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2">Skip to content</a>

      <header className="container flex h-20 items-center justify-between gap-4">
        <Link href="/" className="font-story text-2xl font-semibold text-[#1F2A5C]">Memorybook</Link>
        <nav aria-label="Main" className="flex items-center gap-5 text-sm font-semibold sm:gap-7">
          <a href="#how-it-works" className="hidden hover:underline md:inline">How it works</a>
          {isAuthenticated ? <Link href="/my-books" className="hover:underline">My books</Link> : null}
          {isAuthenticated
            ? <button onClick={logout} className="rounded-full border-2 border-[#1F2A5C] px-4 py-1.5 hover:bg-[#1F2A5C] hover:text-white">Sign out</button>
            : <button onClick={() => startLogin()} className="rounded-full bg-[#1F2A5C] px-4 py-2 text-white hover:bg-[#2C3B7A]">Sign in</button>}
        </nav>
      </header>

      <main id="main">
        <section className="relative overflow-hidden bg-[#D8ECFF]">
          <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full text-[#FFFDF7]" viewBox="0 0 1200 64" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 C150 10 300 64 450 36 C600 8 750 60 900 34 C1050 10 1130 40 1200 30 L1200 64 L0 64 Z" fill="currentColor" /></svg>
          <div className="container relative grid items-center gap-8 pb-24 pt-10 md:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)] lg:pt-16">
            <div className="max-w-xl">
              <h1 className="font-story text-[clamp(2.6rem,6.4vw,4.8rem)] font-semibold leading-[1] text-[#1F2A5C]">Who's this book for?</h1>
              <p className="mt-5 max-w-[46ch] text-lg leading-8 text-[#33407A]">Tell us their name and we'll write a book with them in it. You read every page before anything is printed.</p>
              <label htmlFor="child-name" className="mt-8 block text-sm font-semibold">Their first name</label>
              <input id="child-name" value={name} maxLength={60} onChange={event => setName(event.target.value)} placeholder="e.g. Ama" autoComplete="off" className="mt-2 h-14 w-full max-w-sm rounded-2xl border-2 border-[#1F2A5C] bg-white px-4 font-story text-2xl text-[#1F2A5C] outline-none placeholder:text-[#8C95C4] focus-visible:ring-4 focus-visible:ring-[#FFC83D]" />
              <fieldset className="mt-5">
                <legend className="text-sm font-semibold">They look a bit like</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {looks.map(option => <label key={option} className={`cursor-pointer rounded-full border-2 px-3.5 py-1.5 text-sm font-semibold capitalize ${look === option ? "border-[#1F2A5C] bg-[#1F2A5C] text-white" : "border-[#1F2A5C]/25 bg-white hover:border-[#1F2A5C]"}`}><input type="radio" name="look" value={option} checked={look === option} onChange={() => setLook(option)} className="sr-only" />{option}</label>)}
                </div>
              </fieldset>
            </div>
            <div className="mx-auto w-[min(320px,80vw)]">
              <StoryCharacter look={look} skin={2} name={name || "Your hero"} size={320} label={name.trim() ? `${name.trim()}, the hero of the book` : "The hero of your book"} />
            </div>
          </div>
        </section>

        <section aria-labelledby="choose-heading" className="container pb-20 pt-6">
          <h2 id="choose-heading" className="font-story text-[clamp(1.8rem,3.6vw,2.6rem)] font-semibold">{name.trim() ? `Choose ${name.trim()}'s book` : "Choose their book"}</h2>
          <ul className="mt-8 grid gap-5 md:grid-cols-3">
            {books.map(book => (
              <li key={book.flow}>
                <Link href={forChild(book.flow)} className={`group flex h-full flex-col rounded-[28px] ${book.tint} p-6 outline-none transition-transform hover:-translate-y-1 focus-visible:ring-4 focus-visible:ring-[#1F2A5C]`}>
                  <div className="mx-auto w-[150px]"><StoryCharacter look={book.look} skin={book.skin} size={150} /></div>
                  <h3 className={`mt-4 font-story text-2xl font-semibold ${book.ink}`}>{book.name}</h3>
                  <p className={`mt-2 flex-1 leading-7 ${book.ink}`}>{book.promise}</p>
                  <span className="mt-5 inline-flex w-fit rounded-full bg-[#1F2A5C] px-5 py-2.5 font-semibold text-white group-hover:bg-[#2C3B7A]">{name.trim() ? `Make ${name.trim()}'s ${book.name.toLowerCase()}` : `Make ${/^[aeiou]/i.test(book.name) ? "an" : "a"} ${book.name.toLowerCase()}`}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div id="occasions" className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-3">
            <p className="font-semibold">Or start from a big day:</p>
            {occasions.map(occasion => <Link key={occasion.id} href={forChild("occasion", `occasion=${encodeURIComponent(occasion.id)}`)} className="rounded-full border-2 border-[#1F2A5C]/25 bg-white px-4 py-2 text-sm font-semibold hover:border-[#1F2A5C]">{occasion.label}</Link>)}
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-6 bg-[#FFC83D] py-20">
          <div className="container">
            <h2 className="font-story text-[clamp(1.8rem,3.6vw,2.6rem)] font-semibold">Three steps, a few minutes</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#1F2A5C] font-story text-xl font-semibold text-[#FFC83D]" aria-hidden="true">{index + 1}</span>
                  <div><h3 className="font-story text-xl font-semibold">{step.title}</h3><p className="mt-1 max-w-[34ch] leading-7 text-[#2B3361]">{step.text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="covers" className="container scroll-mt-6 py-20">
          <h2 className="font-story text-[clamp(1.8rem,3.6vw,2.6rem)] font-semibold">A cover to keep</h2>
          <p className="mt-3 max-w-[56ch] text-lg leading-8 text-[#33407A]">Three finishes and five colours, printed at A4 or A3.</p>
          <div className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-6">
            {finishes.map(item => (
              <figure key={item.finish}>
                <div className="flex h-[240px] items-end justify-center rounded-[28px] bg-[#EEF5FF] pb-8 pt-6"><Book3D title="Summer at Nana's" cloth={item.cloth} finish={item.finish} width={130} thickness={22} turn={-4} /></div>
                <figcaption className="mt-4"><p className="font-story text-xl font-semibold">{item.name}</p><p className="mt-1 max-w-[34ch] leading-6 text-[#33407A]">{item.text}</p></figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="bg-[#1F2A5C] py-16 text-white">
          <div className="container grid gap-8 md:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
            <h2 className="font-story text-[clamp(1.8rem,3.6vw,2.4rem)] font-semibold">Private until you share it</h2>
            <ul className="grid gap-5 sm:grid-cols-2">
              <li><p className="font-semibold">Encrypted uploads</p><p className="mt-1 leading-7 text-[#C9D2F2]">Photos and drawings are encrypted before they're stored.</p></li>
              <li><p className="font-semibold">Photos never go to AI</p><p className="mt-1 leading-7 text-[#C9D2F2]">The writing help only sees the name, age and notes you give it, never your pictures.</p></li>
              <li><p className="font-semibold">Watermarked previews</p><p className="mt-1 leading-7 text-[#C9D2F2]">Your original files never reach the browser.</p></li>
              <li><p className="font-semibold">Review links you control</p><p className="mt-1 leading-7 text-[#C9D2F2]">Family links stop working when they expire or when you switch them off.</p></li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="container flex flex-col gap-3 py-8 text-sm text-[#4B568C] sm:flex-row sm:items-center sm:justify-between">
        <span className="font-story font-semibold text-[#1F2A5C]">Memorybook</span>
        <span>No payment is taken online. Orders go to our print desk for review.</span>
      </footer>
    </div>
  );
}
