export const BOOK_TYPES = [
  "photo album",
  "children's storybook",
  "newborn",
  "new sibling",
  "big bro/sis",
  "birthday",
  "bedtime",
] as const;

export type BookType = (typeof BOOK_TYPES)[number];

export const ORDER_STATUSES = ["draft", "ready for order", "submitted", "in production"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Once a book has gone to the print desk it can't be changed or sent again. */
export function isWithPrintDesk(status: string) {
  return status === "submitted" || status === "in production";
}

export const PRINT_DESK_LOCKED_MESSAGE = "This book is with the print desk, so it can't be changed now.";

export const ASSET_KINDS = ["photo", "illustration", "story manuscript", "child reference"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export function isBookType(value: string): value is BookType {
  return BOOK_TYPES.includes(value as BookType);
}
