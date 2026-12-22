import { useAuth } from "@/_core/hooks/useAuth";
import BookshelfItem from "@/components/BookshelfItem";
import ReviewLinkManager from "@/components/ReviewLinkManager";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import { useState } from "react";
import { Link, useLocation } from "wouter";

const flowFor: Record<string, string> = { "photo album": "album", "children's storybook": "storybook", newborn: "occasion", "new sibling": "occasion", "big bro/sis": "occasion", birthday: "occasion", bedtime: "occasion" };

function PageHeader() {
  return (
    <header className="border-b border-[#E6D6C2]">
      <div className="container flex h-18 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
        <Link href="/" className="font-display text-lg font-semibold text-[#33251C]">Memorybook Studio</Link>
        <nav aria-label="Library" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium text-[#6A5546]">
          <Link href="/collaborations" className="hover:text-[#33251C]">Shared with me</Link>
          <Link href="/ai-usage" className="hover:text-[#33251C]">AI credits</Link>
          <Link href="/create/album" className="rounded-full bg-[#2E4254] px-4 py-2 font-semibold text-[#F4ECDF] hover:bg-[#3B536A]">New book</Link>
        </nav>
      </div>
    </header>
  );
}

export default function MyBooks() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const { data: books, isLoading, isError, refetch } = trpc.books.list.useQuery(undefined, { enabled: isAuthenticated });

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#FBF6ED]">
        <PageHeader />
        <main className="container max-w-lg py-24 text-center">
          <h1 className="font-display text-4xl font-semibold text-[#33251C]">Sign in to see your books</h1>
          <p className="mt-4 leading-7 text-[#6A5546]">Your books and uploads are tied to your account, and only you and the people you invite can open them.</p>
          <button onClick={() => startLogin()} className="mt-8 rounded-full bg-[#2E4254] px-6 py-3 font-semibold text-[#F4ECDF] hover:bg-[#3B536A]">Sign in with Google</button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBF6ED] text-[#3B2A20]">
      <PageHeader />
      <main className="container py-12">
        <h1 className="font-display text-[clamp(2rem,4vw,3rem)] font-semibold tracking-[-.02em] text-[#33251C]">Your books</h1>

        {isLoading ? (
          <div className="mt-12 grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading your books">
            {[0, 1, 2].map(index => <div key={index} className="shelf h-[250px] animate-pulse rounded-md bg-[#F1E6D6]" />)}
          </div>
        ) : isError ? (
          <div className="mt-10 max-w-lg">
            <p className="leading-7 text-[#6A5546]">Your books didn't load. Check your connection and try again.</p>
            <button onClick={() => refetch()} className="mt-4 rounded-full border border-[#C9B29A] px-5 py-2.5 font-semibold text-[#3B2A20] hover:bg-white">Try again</button>
          </div>
        ) : books?.length ? (
          <div className="mt-12 grid gap-x-10 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
            {books.map(book => (
              <BookshelfItem key={book.id} book={book} onOpen={() => setLocation(`/create/${flowFor[book.bookType] ?? "album"}?book=${book.id}`)}>
                <details className="group mt-4 border-t border-[#E6D6C2] pt-3">
                  <summary className="cursor-pointer list-none text-sm font-semibold text-[#2E4254] marker:hidden hover:underline">
                    <span className="group-open:hidden">Share for family review</span>
                    <span className="hidden group-open:inline">Hide review links</span>
                  </summary>
                  <div className="mt-3">
                    <ReviewLinkManager bookId={book.id} />
                  </div>
                </details>
              </BookshelfItem>
            ))}
          </div>
        ) : (
          <div className="mt-12 grid items-end gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="shelf flex h-[230px] items-end justify-center gap-4 px-8 pb-1">
              <div className="h-[190px] w-[130px] rounded-[2px_7px_7px_2px] border-2 border-dashed border-[#CDB89F]" aria-hidden="true" />
            </div>
            <div className="max-w-md pb-2">
              <h2 className="font-display text-2xl font-semibold text-[#33251C]">This shelf is waiting for its first book</h2>
              <p className="mt-3 leading-7 text-[#6A5546]">Start with photos you already have, a story your child told you, or a book for a big day.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/create/album" className="rounded-full bg-[#2E4254] px-5 py-2.5 font-semibold text-[#F4ECDF] hover:bg-[#3B536A]">Make a photo album</Link>
                <Link href="/create/storybook" className="rounded-full border border-[#C9B29A] px-5 py-2.5 font-semibold text-[#3B2A20] hover:bg-white">Make a storybook</Link>
                <Link href="/create/occasion" className="rounded-full border border-[#C9B29A] px-5 py-2.5 font-semibold text-[#3B2A20] hover:bg-white">Make an occasion book</Link>
              </div>
            </div>
          </div>
        )}

        <SignOutEverywhere />
      </main>
    </div>
  );
}

/** Ends every session on every device, e.g. after using a shared or lost device. */
function SignOutEverywhere() {
  const [confirming, setConfirming] = useState(false);
  const signOutEverywhere = trpc.auth.logoutEverywhere.useMutation({
    onSuccess: () => { window.location.href = "/"; },
  });
  return (
    <section aria-labelledby="devices-heading" className="mt-24 max-w-xl border-t border-[#E6D6C2] pt-6">
      <h2 id="devices-heading" className="text-base font-semibold text-[#33251C]">Signed in on a shared or lost device?</h2>
      <p className="mt-1 text-sm leading-6 text-[#6A5546]">Sign out everywhere, including here. You'll need to sign in again on each device.</p>
      {confirming ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={() => signOutEverywhere.mutate()} disabled={signOutEverywhere.isPending} className="rounded-full bg-[#8A3B3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9C4545] disabled:opacity-60">
            {signOutEverywhere.isPending ? "Signing out…" : "Sign out on all devices"}
          </button>
          <button onClick={() => setConfirming(false)} className="text-sm font-medium text-[#4E3B2E] underline underline-offset-4">Cancel</button>
        </div>
      ) : (
        <button onClick={() => setConfirming(true)} className="mt-4 rounded-full border border-[#C9B29A] px-5 py-2.5 text-sm font-semibold text-[#3B2A20] hover:bg-white">Sign out on all devices</button>
      )}
      {signOutEverywhere.isError ? <p role="alert" className="mt-3 text-sm text-[#8A3B3B]">That didn't work. Check your connection and try again.</p> : null}
    </section>
  );
}
