/**
 * Ready-made books. Each template is a complete book: words with the child's
 * name in them, and spaces for photos or drawings. Picking one gives a book
 * you can read straight away; AI (when set up) only rewrites the words.
 * All wording here is our own.
 */

export type BookFlow = "album" | "storybook" | "occasion";
export type Slot = { kind: "photo" | "drawing"; shape: "wide" | "tall" | "square" };
export type TemplatePage = { text: string; slots: Slot[]; layout: "full image" | "two-up" | "story spread" | "collage" | "dedication" };
export type BookTemplate = { id: string; flow: BookFlow; occasion?: string; title: string; blurb: string; voice: string; coverTitle: string; pages: TemplatePage[] };
export type Child = { name: string; age?: number | null; look?: string | null; audience?: "boy" | "girl" | "both" };
export type Upload = { id: number; fileName: string; assetKind: string; width: number | null; height: number | null };
export type MadePage = { layout: TemplatePage["layout"]; text: string; slots: Array<Slot & { assetId: number | null; label: string }> };

const wide: Slot = { kind: "photo", shape: "wide" };
const tall: Slot = { kind: "photo", shape: "tall" };
const square: Slot = { kind: "photo", shape: "square" };
const art: Slot = { kind: "drawing", shape: "square" };
const page = (layout: TemplatePage["layout"], text: string, slots: Slot[] = []): TemplatePage => ({ layout, text, slots });

export const BOOK_TEMPLATES: BookTemplate[] = [
  {
    id: "album-first-year", flow: "album", title: "Our first year", blurb: "Twelve months of firsts, from tiny socks to wobbly steps.", voice: "tender, a little funny, written by the family to the child", coverTitle: "{name}'s first year",
    pages: [
      page("full image", "Before you arrived, we counted the days. Then there you were, {name}, and every day started to count.", [tall]),
      page("two-up", "Tiny fingers, tinier toes, and a yawn bigger than you.", [square, square]),
      page("full image", "The first time you smiled at us, the whole room smiled back.", [wide]),
      page("collage", "Bath time, nap time, peekaboo time. Every time was our favourite.", [square, square, square]),
      page("two-up", "Look at you sitting up, reaching out, finding out.", [tall, square]),
      page("full image", "Your first real laugh. We still do the silly voice to hear it again.", [wide]),
      page("two-up", "Bananas, porridge, and a lot of it on the floor.", [square, square]),
      page("full image", "One year of you, {name}. Here's to all the years still to come.", [wide]),
    ],
  },
  {
    id: "album-summer-holiday", flow: "album", title: "Summer holiday", blurb: "Sun, sand and ice cream, in the order it melted.", voice: "bright and breezy, a travel diary for the family", coverTitle: "Summer with {name}",
    pages: [
      page("full image", "Bags packed, snacks packed, and {name} asking \"are we there yet?\" before the end of the street.", [wide]),
      page("two-up", "The first look at the sea. The first run straight towards it.", [wide, tall]),
      page("collage", "Sandcastles, shells and one very brave crab.", [square, square, square]),
      page("full image", "Ice cream for lunch, because holidays have different rules.", [tall]),
      page("two-up", "Long afternoons, longer shadows, sleepy faces in the back seat.", [square, square]),
      page("full image", "The days went quickly. The memories won't.", [wide]),
    ],
  },
  {
    id: "story-bedtime", flow: "storybook", title: "The sleepy star", blurb: "A gentle bedtime story starring their own drawings.", voice: "soft, slow, sleepy; short sentences for reading aloud", coverTitle: "{name} and the sleepy star",
    pages: [
      page("story spread", "One night, when the house was quiet, {name} saw a little star yawning in the window.", [art]),
      page("story spread", "\"I can't sleep,\" said the star. \"I've forgotten how.\" {name} knew exactly what to do.", [art]),
      page("story spread", "First, a warm drink of moonlight. Then a blanket made of the softest cloud.", [art]),
      page("story spread", "{They} told the star about the day: the puddles, the biscuits, the long walk home.", [art]),
      page("story spread", "The star's light grew slow and golden, like a lamp turned low.", [art]),
      page("story spread", "\"Goodnight, {name},\" whispered the star. And {name} was already dreaming.", [art]),
    ],
  },
  {
    id: "story-adventure", flow: "storybook", title: "The map in the garden", blurb: "A treasure hunt where every clue is one of their pictures.", voice: "brave, playful, full of sound effects", coverTitle: "{name}'s great adventure",
    pages: [
      page("story spread", "Under the old flowerpot, {name} found a map. X marked a spot nobody had ever seen.", [art]),
      page("story spread", "Past the hedge that looked like a dragon. Across the lawn that was really an ocean. Splash!", [art]),
      page("story spread", "A beetle in a tiny hat pointed the way. \"Treasure seekers go left,\" it said.", [art]),
      page("story spread", "The path got twisty and the wind got loud, but {name} kept going.", [art]),
      page("story spread", "Under the apple tree, {they} dug and dug, and found... a box of everyone's favourite things.", [art]),
      page("story spread", "The best treasure, {name} decided, was the adventure. And tomorrow there'd be another map.", [art]),
    ],
  },
  {
    id: "story-friendship", flow: "storybook", title: "The friend who was shy", blurb: "A warm story about making a new friend.", voice: "kind and gentle, with a small brave moment", coverTitle: "{name} makes a friend",
    pages: [
      page("story spread", "On the first day, {name} noticed someone sitting all alone by the climbing frame.", [art]),
      page("story spread", "{name} remembered how it felt to be new. {They} took a big breath.", [art]),
      page("story spread", "\"Do you want to see my drawing?\" {name} asked. It was a purple horse with seven legs.", [art]),
      page("story spread", "The shy one smiled. \"I can draw the eighth leg,\" they said.", [art]),
      page("story spread", "They drew until the bell rang: horses, rockets, a castle for both of them.", [art]),
      page("story spread", "Being brave for one moment, {name} found, can make a friend for a long time.", [art]),
    ],
  },
  {
    id: "occasion-newborn", flow: "occasion", occasion: "newborn", title: "Hello, little one", blurb: "A welcome to the world, and everyone waiting to meet them.", voice: "hushed and loving, a lullaby in prose", coverTitle: "Hello, {name}",
    pages: [
      page("full image", "Hello, {name}. The world has been getting ready for you.", [tall]),
      page("story spread", "The trees practised their whispering. The moon polished its glow.", [square]),
      page("story spread", "Your family made a list of songs to sing and stories to tell.", [square]),
      page("full image", "And when you arrived, small and new and perfectly you, everyone held their breath.", [wide]),
      page("story spread", "You have tiny hands now, but one day they'll hold the whole sky.", [square]),
      page("full image", "Welcome home, {name}. We are so glad you're here.", [wide]),
    ],
  },
  {
    id: "occasion-new-sibling", flow: "occasion", occasion: "new sibling", title: "One more to love", blurb: "For the day the family grows by one.", voice: "joyful and reassuring", coverTitle: "{name} has a new sibling",
    pages: [
      page("full image", "Something exciting is happening in {name}'s house.", [wide]),
      page("story spread", "There's a new cot, a pile of tiny clothes, and a lot of whispering.", [square]),
      page("story spread", "Then one day, the door opens, and there's a brand new person to meet.", [square]),
      page("story spread", "They're very small. They sleep a lot. They cry a bit. They're still learning.", [square]),
      page("full image", "{name} can show them everything: the best spoon, the funniest face, the softest teddy.", [wide]),
      page("full image", "A family with more love in it than ever. And {name} right in the middle.", [wide]),
    ],
  },
  {
    id: "occasion-big-bro-sis", flow: "occasion", occasion: "big bro/sis", title: "The biggest job", blurb: "Helps an older child get ready for the new baby.", voice: "encouraging, makes the child feel important", coverTitle: "Big {name}",
    pages: [
      page("full image", "{name} is about to get the biggest job in the whole family.", [tall]),
      page("story spread", "Big brothers and big sisters are excellent at many things.", [square]),
      page("story spread", "Like singing songs, finding lost socks, and making the baby laugh.", [square]),
      page("story spread", "Babies can't do much yet. They watch everything their big sibling does.", [square]),
      page("story spread", "Sometimes grown-ups will be busy with the baby. But there's always a cuddle for {name}.", [square]),
      page("full image", "The baby is lucky. They have {name} to look up to.", [wide]),
    ],
  },
  {
    id: "occasion-birthday", flow: "occasion", occasion: "birthday", title: "The year you grew", blurb: "A story about the year they just had.", voice: "celebratory, bouncy, a party in words", coverTitle: "Happy birthday, {name}!",
    pages: [
      page("full image", "Wake up, {name}! Today is a very special day.", [wide]),
      page("story spread", "This year you grew taller. You learned new words, new games, and new jokes.", [square]),
      page("story spread", "You were brave at the doctor's and kind to a friend who was sad.", [square]),
      page("story spread", "You found out what you love: {their} favourite song is on repeat.", [square]),
      page("full image", "Now there's cake, and candles, and everybody singing.", [wide]),
      page("full image", "Make a wish, {name}. You're {age} today, and the best is still to come.", [tall]),
    ],
  },
  {
    id: "occasion-bedtime", flow: "occasion", occasion: "bedtime", title: "Goodnight, everyone", blurb: "A short story to read at the end of the day.", voice: "calm, rhythmic, gently winding down", coverTitle: "Goodnight, {name}",
    pages: [
      page("story spread", "The sun is going down, {name}. Time to say goodnight.", [square]),
      page("story spread", "Goodnight to the swings, goodnight to the slide.", [square]),
      page("story spread", "Goodnight to the cat curled up by the door.", [square]),
      page("story spread", "Goodnight, toothbrush. Goodnight, bath. Goodnight, cosy pyjamas.", [square]),
      page("story spread", "Goodnight to the stars, who are just waking up.", [square]),
      page("full image", "And goodnight to you, {name}. Sleep tight. We love you.", [wide]),
    ],
  },
];

export function templatesFor(flow: BookFlow, occasion?: string): BookTemplate[] {
  return BOOK_TEMPLATES.filter(template => template.flow === flow && (flow !== "occasion" || !occasion || template.occasion === occasion));
}

export function getTemplate(id: string): BookTemplate | undefined {
  return BOOK_TEMPLATES.find(template => template.id === id);
}

const PRONOUNS = { girl: { they: "she", them: "her", their: "her" }, boy: { they: "he", them: "him", their: "his" }, both: { they: "they", them: "them", their: "their" } } as const;
const capitalise = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** Fills {name}, {age} and pronoun tokens. Uses a replacer function so "$" in names is kept literally. */
export function personalise(text: string, child: Child): string {
  const pronouns = PRONOUNS[child.audience ?? "both"] ?? PRONOUNS.both;
  const values: Record<string, string> = {
    name: child.name.trim(),
    age: child.age != null && child.age >= 0 ? String(child.age) : "little",
    they: pronouns.they, them: pronouns.them, their: pronouns.their,
    They: capitalise(pronouns.they), Their: capitalise(pronouns.their),
  };
  return text.replace(/\{(name|age|they|them|their|They|Their)\}/g, (_match, key: string) => values[key]);
}

const isWide = (upload: Upload) => Boolean(upload.width && upload.height && upload.width / upload.height >= 1.2);
const slotKindFor = (upload: Upload): Slot["kind"] => upload.assetKind === "illustration" ? "drawing" : "photo";

/** What an empty picture space says. Occasion books are illustrated for the child, so nothing is missing there. */
export function emptyLabel(template: BookTemplate, slot: Slot, child: Child) {
  if (template.flow === "occasion") return personalise("Drawn for {name} by our illustrator", child);
  return slot.kind === "drawing" ? "Add a drawing" : "Add a photo";
}

/** Builds the book's pages: words personalised, uploads placed into slots in order. Nothing is dropped. */
export function fillTemplate(template: BookTemplate, child: Child, uploads: Upload[]): MadePage[] {
  const pages: MadePage[] = template.pages.map(templatePage => ({
    layout: templatePage.layout,
    text: personalise(templatePage.text, child),
    slots: templatePage.slots.map(slot => ({ ...slot, assetId: null, label: emptyLabel(template, slot, child) })),
  }));
  const freeSlots = pages.flatMap(made => made.slots);
  const leftovers: Upload[] = [];
  for (const upload of uploads) {
    const kind = slotKindFor(upload);
    const candidates = freeSlots.filter(slot => slot.assetId === null && slot.kind === kind);
    const preferred = kind === "photo" ? candidates.find(slot => isWide(upload) ? slot.shape === "wide" : slot.shape !== "wide") : undefined;
    const slot = preferred ?? candidates[0];
    if (!slot) { leftovers.push(upload); continue; }
    slot.assetId = upload.id;
    slot.label = upload.fileName;
  }
  for (let index = 0; index < leftovers.length; index += 3) {
    const group = leftovers.slice(index, index + 3);
    pages.push({
      layout: "collage",
      text: personalise("More moments with {name}.", child),
      slots: group.map(upload => ({ kind: slotKindFor(upload), shape: "square" as const, assetId: upload.id, label: upload.fileName })),
    });
  }
  return pages;
}

/** Titles the app may replace when a book is made: the sample titles, and any template's cover title for any child. A title the parent wrote is kept. */
export const SAMPLE_TITLES = ["The year we loved", "A story for you", "A book made just for you", ""];
const coverTitlePatterns = BOOK_TEMPLATES.map(template => new RegExp(`^${template.coverTitle
  .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  .replace(/\\\{name\\\}/g, "\\p{Lu}[\\p{L}'’-]*(?: \\p{Lu}[\\p{L}'’-]*)?")
  .replace(/\\\{age\\\}/g, "(?:\\d{1,3}|little)")
  .replace(/\\\{(they|them|their|They|Their)\\\}/g, "[A-Za-z]{2,5}")}$`, "u"));
export function isAutoTitle(title: string) {
  const trimmed = title.trim();
  return SAMPLE_TITLES.includes(trimmed) || coverTitlePatterns.some(pattern => pattern.test(trimmed));
}

/** Completion tokens for rewriting a whole book: room for reasoning plus every page, capped. */
export function writingBudget(pages: number) {
  return Math.min(8000, 1600 + 320 * Math.max(1, pages));
}
