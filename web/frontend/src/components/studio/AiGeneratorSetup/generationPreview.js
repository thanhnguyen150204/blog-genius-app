export const PREVIEW_GENERATION = false;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function previewTitles(keyword, language) {
  await delay(600);
  const titles = language === "Vietnamese"
    ? [`Cách chọn ${keyword} phù hợp với nhu cầu`, `5 điều cần biết về ${keyword}`, `Hướng dẫn về ${keyword} cho người mới`]
    : [`How to choose ${keyword}`, `5 things to know about ${keyword}`, `A beginner’s guide to ${keyword}`];
  return Response.json({
    success: true,
    recommendedTitle: titles[0],
    candidates: titles.map((title, i) => ({ title, length: title.length, seoScore: 92 - i * 3 })),
  });
}

export async function previewOutline(keyword, { language, includeFaq }) {
  await delay(800);
  const vi = language === "Vietnamese";
  const outline = [
    { level: "h2", title: vi ? `Tổng quan về ${keyword}` : `Understanding ${keyword}` },
    { level: "h2", title: vi ? "Tiêu chí lựa chọn" : "What to look for" },
    { level: "h3", title: vi ? "Nhu cầu sử dụng" : "Your needs" },
    { level: "h3", title: vi ? "Chi phí dự kiến" : "Expected costs" },
    { level: "h2", title: vi ? "Những sai lầm thường gặp" : "Common mistakes" },
  ];
  if (includeFaq) {
    outline.push(
      { level: "h2", title: vi ? "Câu hỏi thường gặp" : "Frequently asked questions" },
      { level: "h3", title: vi ? "Người mới nên bắt đầu từ đâu?" : "Where should beginners start?" }
    );
  }
  return Response.json({ success: true, outline });
}

export function playGenerationPreview(plan, onProgress, onDone) {
  const count = plan.sections.length;
  const sectionMs = Math.max(600, Math.min(1100, Math.round(5600 / count)));
  const layoutStart = 1800 + count * sectionMs;
  const reviewStart = layoutStart + (plan.withImage ? 1600 : 950);
  const timers = [];
  const schedule = (ms, stage, percent, section = -1) => {
    timers.push(setTimeout(() => onProgress({ ...plan, stage, percent, section }), ms));
  };

  schedule(850, 1, 15);
  plan.sections.forEach((_, index) => {
    schedule(1800 + index * sectionMs, 2, 30 + Math.floor(50 * index / count), index);
  });
  schedule(layoutStart, 3, 80);
  schedule(reviewStart, 4, 94);
  schedule(reviewStart + 1050, 5, 100);
  timers.push(setTimeout(onDone, reviewStart + 3200));
  return () => timers.forEach(clearTimeout);
}
