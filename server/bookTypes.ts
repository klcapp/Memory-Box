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

export const ASSET_KINDS = ["photo", "illustration", "story manuscript", "child reference"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export function isBookType(value: string): value is BookType {
  return BOOK_TYPES.includes(value as BookType);
}
