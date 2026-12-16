export function activityInitials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "M";
}

export function activityPresenceSummary(people: Array<{ userId: number; displayName: string; pageId?: number | null }>) {
  return people.slice(0, 5).map(person => {
    const summary = { userId: person.userId, displayName: person.displayName, initials: activityInitials(person.displayName) };
    return person.pageId === undefined ? summary : { ...summary, pageId: person.pageId };
  });
}

export function activityRevisionLabel(revision: { actorName: string; action: string; layout: string }) {
  return `${revision.actorName} · ${revision.action} · ${revision.layout}`;
}

export function unreadCollaborationCount(alerts: Array<{ readAt: Date | null }>) {
  return alerts.filter(alert => !alert.readAt).length;
}
