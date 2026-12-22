import Book3D, { clothFor, finishFor } from "@/components/Book3D";
import type { ReactNode } from "react";

export type ShelfBook = {
  id: number;
  title: string;
  bookType: string;
  status: string;
  coverColor: string | null;
  coverStyle: string | null;
  printSize?: string | null;
};

const statusLabels: Record<string, string> = {
  draft: "Draft",
  "ready for order": "Ready to order",
  submitted: "With the print desk",
  "in production": "Being printed",
};

// What happens next, in the words a family would use. No dates: the print desk updates these by hand.
const statusHints: Record<string, string> = {
  draft: "Pick up where you left off any time.",
  "ready for order": "Ready when you are. Send it from the preview.",
  submitted: "They're checking it before printing. It can't be changed now.",
  "in production": "Printing and binding. The print desk will be in touch about delivery.",
};

const typeLabels: Record<string, string> = {
  "photo album": "Photo album",
  "children's storybook": "Storybook",
  newborn: "Newborn book",
  "new sibling": "New sibling book",
  "big bro/sis": "Big brother or sister book",
  birthday: "Birthday book",
  bedtime: "Bedtime book",
};

export function bookTypeLabel(bookType: string) {
  return typeLabels[bookType] ?? bookType;
}

export function bookStatusLabel(status: string) {
  return statusLabels[status] ?? status;
}

/** One book standing on the shelf, with its details and actions underneath. */
export default function BookshelfItem({ book, onOpen, children }: { book: ShelfBook; onOpen: () => void; children?: ReactNode }) {
  const finish = finishFor(book.coverStyle);
  return (
    <article className="flex flex-col">
      <button onClick={onOpen} aria-label={book.status === "draft" || book.status === "ready for order" ? `Keep working on ${book.title}` : `See ${book.title}`} className="shelf group flex h-[250px] items-end justify-center rounded-md pb-1 outline-none focus-visible:ring-2 focus-visible:ring-[#B4664A] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FBF6ED]">
        <Book3D title={book.title} cloth={clothFor(book.coverColor)} finish={finish} width={140} thickness={finish === "leather" ? 26 : 22} responsive />
      </button>
      <div className="mt-8">
        <h2 className="font-display text-xl font-semibold leading-snug text-[#33251C]">{book.title}</h2>
        <p className="mt-1 text-sm text-[#6A5546]">
          {bookTypeLabel(book.bookType)}
          {book.printSize ? `, ${book.printSize}` : ""}
        </p>
        <p className="mt-2 inline-flex items-center gap-2 text-sm text-[#4E3B2E]">
          <span className={`h-2 w-2 rounded-full ${book.status === "draft" ? "bg-[#C99B42]" : "bg-[#5E8A62]"}`} aria-hidden="true" />
          {bookStatusLabel(book.status)}
        </p>
        {statusHints[book.status] ? <p className="mt-1 text-sm leading-6 text-[#6A5546]">{statusHints[book.status]}</p> : null}
        {children}
      </div>
    </article>
  );
}
