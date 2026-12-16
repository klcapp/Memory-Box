export function countUnreadFeedback(comments: Array<{ ownerReadAt: Date | null; resolvedAt: Date | null }>) {
  return comments.filter(comment => !comment.ownerReadAt && !comment.resolvedAt).length;
}
