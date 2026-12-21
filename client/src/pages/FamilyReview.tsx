import BookPreview3D from "@/components/BookPreview3D";
import { trpc } from "@/lib/trpc";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useRoute } from "wouter";

const dateFormat: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
const dateTimeFormat: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };

function Wordmark() {
  return <span className="font-display text-lg font-semibold text-[#F8F1E6]">Memorybook Studio</span>;
}

export default function FamilyReview() {
  const [, params] = useRoute("/review/:token");
  const token = params?.token ?? "missing";
  const [page, setPage] = useState(1);
  const [reviewerName, setReviewerName] = useState("");
  const [comment, setComment] = useState("");
  const utils = trpc.useUtils();
  const { data, isLoading, error } = trpc.collaboration.getSharedPreview.useQuery({ token, page }, { enabled: Boolean(params?.token) });
  const { data: comments = [] } = trpc.collaboration.listReviewComments.useQuery({ token, page }, { enabled: Boolean(data) });
  const addComment = trpc.collaboration.addReviewComment.useMutation({ onSuccess: () => { setComment(""); utils.collaboration.listReviewComments.invalidate({ token, page }); } });
  const submitComment = () => { if (comment.trim()) addComment.mutate({ token, page, reviewerName: reviewerName.trim() || undefined, comment: comment.trim() }); };

  if (isLoading) {
    return <div className="grid min-h-screen place-items-center bg-[#2E4254] text-[#D6CBBA]">Opening the book…</div>;
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#2E4254] text-[#F4ECDF]">
        <header className="container flex h-20 items-center"><Wordmark /></header>
        <main className="container max-w-lg py-20">
          <h1 className="font-display text-4xl font-semibold leading-tight text-[#FBF4E8]">This link has stopped working</h1>
          <p className="mt-4 leading-7 text-[#D6CBBA]">It may have expired, or the person who sent it switched it off. Ask them for a new link.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FBF6ED] text-[#3B2A20]">
      <div className="bg-[#2E4254] text-[#F4ECDF]">
        <header className="container flex h-20 items-center justify-between gap-4">
          <Wordmark />
          <p className="text-sm text-[#D6CBBA]">Family review</p>
        </header>
        <section className="container grid items-center gap-10 pb-16 pt-6 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:pb-20">
          <div>
            <h1 className="font-display text-[clamp(2.3rem,5vw,3.6rem)] font-semibold leading-[1.05] tracking-[-.02em] text-[#FBF4E8]">{data.title}</h1>
            <p className="mt-5 max-w-[46ch] text-lg leading-8 text-[#D6CBBA]">
              You've been asked what you think. Turn the pages and leave a comment on any of them.
            </p>
            <p className="mt-6 max-w-[46ch] text-sm leading-6 text-[#B9AE9F]">
              This is a watermarked copy; the original photos aren't shared. The link works until {new Date(data.expiresAt).toLocaleDateString(undefined, dateFormat)}.
            </p>
          </div>
          <BookPreview3D
            frame={{ page: data.page, pageCount: data.pageCount, frameDataUri: data.frameDataUri, protection: { serverRenderedWatermark: true } }}
            onPrevious={() => setPage(current => Math.max(1, current - 1))}
            onNext={() => setPage(current => Math.min(data.pageCount, current + 1))}
          />
        </section>
      </div>

      <main className="container max-w-3xl py-14">
        <h2 className="font-display text-3xl font-semibold text-[#33251C]">Comments on page {page}</h2>
        <form className="mt-6 grid gap-4" onSubmit={event => { event.preventDefault(); submitComment(); }}>
          <div className="grid items-start gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
            <label className="grid gap-1.5 text-sm font-medium text-[#3B2A20]">
              <span>Your name <span className="font-normal text-[#6A5546]">(optional)</span></span>
              <input value={reviewerName} onChange={event => setReviewerName(event.target.value)} maxLength={60} autoComplete="given-name" className="h-11 rounded-lg border border-[#D8C6B1] bg-white px-3 text-base text-[#33251C] outline-none focus:border-[#2E4254] focus:ring-2 focus:ring-[#C9D6E2]" />
            </label>
            <label className="grid gap-1.5 text-sm font-medium text-[#3B2A20]">
              <span>Your comment</span>
              <textarea value={comment} onChange={event => setComment(event.target.value)} rows={4} maxLength={500} placeholder="I love this page. Could we add a line about…" className="rounded-lg border border-[#D8C6B1] bg-white px-3 py-2.5 text-base leading-7 text-[#33251C] outline-none placeholder:text-[#9C8877] focus:border-[#2E4254] focus:ring-2 focus:ring-[#C9D6E2]" />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-4">
            {addComment.isError ? <p role="alert" className="text-sm text-[#8A3B3B]">{addComment.error.data?.code === "TOO_MANY_REQUESTS" ? "That's a lot of comments at once. Please wait a few minutes." : "Your comment wasn't sent. Please try again."}</p> : null}
            <button type="submit" disabled={!comment.trim() || addComment.isPending} className="rounded-full bg-[#2E4254] px-6 py-3 font-semibold text-[#F4ECDF] hover:bg-[#3B536A] disabled:opacity-50">
              {addComment.isPending ? "Sending…" : "Send comment"}
            </button>
          </div>
        </form>

        <div className="mt-10 border-t border-[#E6D6C2]">
          {comments.length ? (
            <ul className="divide-y divide-[#E6D6C2]">
              {comments.map(item => (
                <li key={item.id} className="py-5">
                  <p className="text-sm font-semibold text-[#33251C]">{item.reviewerName || "Family member"}</p>
                  <p className="mt-0.5 text-xs text-[#6A5546]">{new Date(item.createdAt).toLocaleString(undefined, dateTimeFormat)}</p>
                  <p className="mt-2 max-w-[65ch] leading-7 text-[#3B2A20]">{item.comment}</p>
                  {item.ownerReply ? <p className="mt-3 border-l-2 border-[#C9D6E2] pl-3 text-sm leading-6 text-[#4E3B2E]"><span className="font-semibold">Reply: </span>{item.ownerReply}</p> : null}
                  {item.resolvedAt ? <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#4F7552]"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Done</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-[#6A5546]">No comments on this page yet.</p>
          )}
        </div>
      </main>
    </div>
  );
}
