// "Download your data" in Privacy and your data: everything the account holds, as one JSON file,
// so anyone can see or move what sequenta keeps without writing to ask (GDPR articles 15 and 20).
export function buildDataExport({ email, todos, courses, quickLinks, planner, canvas, prefs, now = new Date() }) {
  return {
    app: "sequenta",
    exportedAt: now.toISOString(),
    account: { email: email ?? null },
    tasksAndEvents: todos ?? [],
    categories: courses ?? [],
    quickLinks: quickLinks ?? [],
    planner: planner ?? {},
    // Includes the Canvas feed link, which is a secret: keep the file somewhere private
    canvas: canvas ?? {},
    onboarding: prefs ?? {},
  };
}

export const exportFileName = (now = new Date()) => `sequenta-data-${now.toISOString().slice(0, 10)}.json`;

export function downloadDataExport(data, now = new Date()) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = exportFileName(now);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
