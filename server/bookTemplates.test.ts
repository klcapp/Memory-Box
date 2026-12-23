import { describe, expect, it } from "vitest";
import { BOOK_TEMPLATES, fillTemplate, getTemplate, personalise, templatesFor, type BookTemplate, type Upload , isAutoTitle, writingBudget } from "../shared/bookTemplates";

const photo = (id: number, width: number, height: number): Upload => ({ id, fileName: `photo-${id}.jpg`, assetKind: "photo", width, height });
const drawing = (id: number): Upload => ({ id, fileName: `drawing-${id}.jpg`, assetKind: "illustration", width: 2000, height: 1500 });

describe("personalise", () => {
  it("fills the name, age and pronouns", () => {
    expect(personalise("{name} is {age}. We love {them} and {their} smile; {they} laugh.", { name: "Ama", age: 4, audience: "girl" })).toBe("Ama is 4. We love her and her smile; she laugh.");
    expect(personalise("{They} wave.", { name: "Theo", audience: "boy" })).toBe("He wave.");
    expect(personalise("{they} {them} {their}", { name: "Kit", audience: "both" })).toBe("they them their");
  });

  it("keeps names exactly as typed, accents and apostrophes included", () => {
    expect(personalise("Hello, {name}!", { name: "Zoë" })).toBe("Hello, Zoë!");
    expect(personalise("Hello, {name}!", { name: "D'Arcy $1" })).toBe("Hello, D'Arcy $1!");
  });

  it("drops the age sentence cleanly when no age is given", () => {
    expect(personalise("{name} is {age}.", { name: "Ama" })).toBe("Ama is little.");
  });
});

describe("the template library", () => {
  it("has unique ids, a template for each flow and occasion, and only known tokens", () => {
    const ids = BOOK_TEMPLATES.map(template => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(templatesFor("album").length).toBeGreaterThanOrEqual(2);
    expect(templatesFor("storybook").length).toBeGreaterThanOrEqual(3);
    for (const occasion of ["newborn", "new sibling", "big bro/sis", "birthday", "bedtime"]) expect(templatesFor("occasion", occasion)).toHaveLength(1);
    for (const template of BOOK_TEMPLATES) {
      expect(template.pages.length).toBeGreaterThanOrEqual(6);
      const text = [template.coverTitle, ...template.pages.map(page => page.text)].join(" ");
      expect(text.match(/\{[^}]*\}/g)?.every(token => ["{name}", "{age}", "{they}", "{them}", "{their}", "{They}", "{Their}"].includes(token)) ?? true).toBe(true);
    }
    expect(getTemplate("album-first-year")?.flow).toBe("album");
    expect(getTemplate("nope")).toBeUndefined();
  });
});

describe("fillTemplate", () => {
  const album: BookTemplate = { id: "t", flow: "album", title: "T", blurb: "", voice: "", coverTitle: "{name}", pages: [
    { layout: "full image", text: "One {name}", slots: [{ kind: "photo", shape: "tall" }] },
    { layout: "two-up", text: "Two", slots: [{ kind: "photo", shape: "wide" }, { kind: "photo", shape: "square" }] },
  ] };

  it("places photos in upload order, preferring wide slots for wide photos", () => {
    const pages = fillTemplate(album, { name: "Ama" }, [photo(1, 3000, 2000), photo(2, 1500, 2000), photo(3, 2000, 2000)]);
    expect(pages[0].text).toBe("One Ama");
    expect(pages[1].slots[0].assetId).toBe(1); // the wide photo goes to the wide slot
    expect(pages[0].slots[0].assetId).toBe(2);
    expect(pages[1].slots[1].assetId).toBe(3);
    expect(pages[0].slots[0].label).toBe("photo-2.jpg");
  });

  it("never drops an upload: extras go on added pages", () => {
    const pages = fillTemplate(album, { name: "Ama" }, [1, 2, 3, 4, 5, 6].map(id => photo(id, 2000, 2000)));
    const placed = pages.flatMap(page => page.slots.map(slot => slot.assetId)).filter(Boolean);
    expect(placed.sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pages.length).toBeGreaterThan(2);
    expect(pages.at(-1)?.layout).toBe("collage");
  });

  it("leaves friendly empty slots when there are too few uploads", () => {
    const pages = fillTemplate(album, { name: "Ama" }, []);
    expect(pages.flatMap(page => page.slots)).toEqual(expect.arrayContaining([expect.objectContaining({ assetId: null, label: "Add a photo" })]));
  });

  it("puts drawings only into drawing slots, and photos never there", () => {
    const story: BookTemplate = { ...album, flow: "storybook", pages: [
      { layout: "story spread", text: "Once", slots: [{ kind: "drawing", shape: "square" }] },
      { layout: "full image", text: "Then", slots: [{ kind: "photo", shape: "wide" }] },
    ] };
    const pages = fillTemplate(story, { name: "Leo" }, [photo(1, 3000, 2000), drawing(2)]);
    expect(pages[0].slots[0]).toMatchObject({ assetId: 2, kind: "drawing" });
    expect(pages[1].slots[0]).toMatchObject({ assetId: 1, kind: "photo" });
    expect(fillTemplate(story, { name: "Leo" }, [])[0].slots[0].label).toBe("Add a drawing");
  });

  it("labels an occasion book's picture spaces as drawn for the child, not as missing photos", () => {
    const pages = fillTemplate(getTemplate("occasion-birthday")!, { name: "Ama" }, []);
    expect(pages[0].slots[0]).toMatchObject({ assetId: null, label: "Drawn for Ama by our illustrator" });
  });
});

describe("isAutoTitle", () => {
  it("treats sample titles and any template's personalised cover title as replaceable", () => {
    expect(isAutoTitle("A book made just for you")).toBe(true);
    expect(isAutoTitle("")).toBe(true);
    expect(isAutoTitle("Ama and the sleepy star")).toBe(true);
    expect(isAutoTitle("Happy birthday, Kofi!")).toBe(true);
  });
  it("keeps a title the parent wrote", () => {
    expect(isAutoTitle("Our summer in Accra")).toBe(false);
    expect(isAutoTitle("Ama and the sleepy star, signed by Grandma")).toBe(false);
    expect(isAutoTitle("Big adventures in Rome")).toBe(false);
    expect(isAutoTitle("Summer with my grandparents")).toBe(false);
    expect(isAutoTitle("Hello, Mary Jane")).toBe(true);
  });
});

describe("writingBudget", () => {
  it("gives longer books more room to answer, within a ceiling", () => {
    expect(writingBudget(6)).toBeGreaterThanOrEqual(2400);
    expect(writingBudget(20)).toBeGreaterThan(writingBudget(6));
    expect(writingBudget(200)).toBe(8000);
  });
});
