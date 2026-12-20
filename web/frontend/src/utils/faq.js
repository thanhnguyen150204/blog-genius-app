import { buildFaqSchema, getFaqItems, isFaqSectionGroup } from "../../../shared/faq.js";

function htmlToText(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content.querySelectorAll("script, style").forEach((el) => el.remove());
  return template.content.textContent;
}

export function getEditorFaqSchema(blocks = []) {
  return buildFaqSchema(blocks.flatMap((block) => getFaqItems(block, htmlToText)));
}

export function withoutFaqSections(html) {
  if (!html || typeof html !== "string") return html;
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const heading of body.querySelectorAll("h2")) {
    const siblings = [];
    for (let el = heading.nextElementSibling; el && !el.matches("h1, h2"); el = el.nextElementSibling) {
      siblings.push(el);
    }
    const children = siblings.filter((el) => el.matches("h3")).map((el) => el.textContent);
    if (isFaqSectionGroup({ title: heading.textContent, children })) {
      heading.remove();
      siblings.forEach((el) => el.remove());
    }
  }
  return body.innerHTML;
}
