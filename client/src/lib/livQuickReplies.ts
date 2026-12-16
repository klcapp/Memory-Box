export type LivQuickReplyContext = { bookType: string; pageNumber: number; layout: string; textBlocks: string[]; collaborationActivity?: string[] } | undefined;

export function getLivQuickReplies(pageContext: LivQuickReplyContext) {
  if (!pageContext) return ["How do family review links work?", "Which layout fits a bedtime story?", "Are my photos private before I order?"];
  return pageContext.collaborationActivity?.length ? ["Summarize recent collaboration changes", "Suggest final design polish", "Is this layout balanced?"] : ["Suggest a stronger page rhythm", "Improve the wording on this page", "Is this layout balanced?"];
}
