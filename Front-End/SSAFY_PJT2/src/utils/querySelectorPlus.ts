// // src/utils/querySelectorPlus.ts
// export function buildSelector(el: Element): string {
//   if (!el || el === document.body) return "body";
//   const id = (el as HTMLElement).id;
//   if (id) return `#${CSS.escape(id)}`;

//   const parts: string[] = [];
//   let curr: Element | null = el;
//   while (curr && curr !== document.body) {
//     const cid = (curr as HTMLElement).id;
//     if (cid) { parts.unshift(`#${CSS.escape(cid)}`); break; }
//     let part = curr.tagName.toLowerCase();
//     const cls = ((curr as HTMLElement).className || "")
//       .toString().trim().split(/\s+/).filter(Boolean).slice(0, 2);
//     if (cls.length) part += "." + cls.map(c => CSS.escape(c)).join(".");
//     parts.unshift(part);
//     curr = curr.parentElement;
//   }
//   return parts.join(">");
// }
// src/utils/querySelectorPlus.ts
export function buildSelector(el: Element): string {
  if (!el || el === document.body) return "body";

  const id = (el as HTMLElement).id;
  if (id) return `#${CSS.escape(id)}`;

  function nthPart(node: Element) {
    const parent = node.parentElement;
    const tag = node.tagName.toLowerCase();
    if (!parent) return tag;
    const siblings = Array.from(parent.children).filter(
      c => (c as Element).tagName.toLowerCase() === tag
    );
    const idx = siblings.indexOf(node) + 1; // 1-based
    return `${tag}:nth-of-type(${idx})`;
  }

  const parts: string[] = [];
  let curr: Element | null = el;

  while (curr && curr !== document.body) {
    const cid = (curr as HTMLElement).id;
    if (cid) { parts.unshift(`#${CSS.escape(cid)}`); break; }
    parts.unshift(nthPart(curr));
    curr = curr.parentElement;
  }
  return parts.join(" > ");
}
