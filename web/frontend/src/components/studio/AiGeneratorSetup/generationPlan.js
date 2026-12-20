import { isFaqSectionGroup } from "../../../../../shared/faq.js";

export function buildWritingSections(outline, title, includeFaq, t) {
  const sections = [title || t("aiGeneratorSetup.progress.intro")];
  let hasFaq = false;
  for (let i = 0; i < outline.length; i++) {
    const heading = outline[i];
    if (heading.level === "h1" || !heading.title) continue;
    if (heading.level === "h2") {
      const children = [];
      while (outline[i + children.length + 1]?.level === "h3") {
        children.push(outline[i + children.length + 1].title);
      }
      if (isFaqSectionGroup({ ...heading, isFaq: heading.isFaqSection, children })) {
        i += children.length;
        if (!includeFaq) continue;
        hasFaq = true;
      }
    }
    sections.push(heading.title);
  }
  if (sections.length === 1) {
    sections.push(t("aiGeneratorSetup.progress.body"), t("aiGeneratorSetup.progress.conclusion"));
  }
  if (includeFaq && !hasFaq) sections.push(t("aiGeneratorSetup.progress.faq"));
  return sections;
}

export function updateLiveProgress(previous, event) {
  if (!previous) return previous;
  const sections = [...(event.sectionTitles || previous.sections)];
  const hasReview = event.hasReview ?? previous.hasReview;
  const layout = hasReview ? 4 : 3;
  const stages = {
    outline: 0, init: 1, section: 2, section_done: 2,
    review: 3, rewrite: 3, rewrite_done: 3,
    sections_done: layout, image: layout, generated: layout + 1,
  };
  const active = event.activeSections || [];
  const completed = event.completedSections || [];
  const section = (active[0] || event.currentSection || 0) - 1;
  if (event.title && event.currentSection) sections[event.currentSection - 1] = event.title;
  const stage = stages[event.phase] ?? previous.stage;
  return {
    ...previous,
    sections,
    hasReview,
    stage,
    section,
    rewriting: hasReview && stage === 3 && active.length > 0,
    sectionStates: stage === 2 || (stage === 3 && hasReview)
      ? sections.map((_, i) => {
          if (active.includes(i + 1)) return "active";
          return completed.includes(i + 1) ? "done" : "pending";
        })
      : undefined,
    percent: Math.max(previous.percent, event.percent ?? 0),
  };
}
