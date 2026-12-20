const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const activeMarks = new WeakMap();

/** Mark only an existing syllable; callers control the animation and its lifetime. */
export function markSyllableRetry(element, index) {
  if (!Number.isInteger(index) || index < 0 || !element?.querySelectorAll) return () => {};

  const marks = [];
  for (const node of element.querySelectorAll(`[data-syllable="${index}"]`)) {
    const svgPath = node.namespaceURI === SVG_NAMESPACE && node.localName === 'path';
    const printSpan = node.localName === 'span' && node.classList.contains('chain-syllable');
    if (!svgPath && !printSpan) continue;

    let mark = activeMarks.get(node);
    if (!mark) {
      if (svgPath) {
        const parent = node.parentNode;
        if (!parent) continue;
        const wrapper = node.ownerDocument.createElementNS(SVG_NAMESPACE, 'g');
        wrapper.setAttribute('class', 'speech-retry-svg');
        parent.insertBefore(wrapper, node);
        wrapper.append(node);
        mark = { uses: 0, wrapper };
      } else {
        const addedClass = !node.classList.contains('speech-retry');
        node.classList.add('speech-retry');
        mark = { uses: 0, addedClass };
      }
      activeMarks.set(node, mark);
    }
    mark.uses++;
    marks.push({ node, mark });
  }

  let cleaned = false;
  return () => {
    if (cleaned) return;
    cleaned = true;
    for (const { node, mark } of marks) {
      if (--mark.uses) continue;
      activeMarks.delete(node);
      if (mark.wrapper) {
        const parent = mark.wrapper.parentNode;
        if (parent && node.parentNode === mark.wrapper) parent.insertBefore(node, mark.wrapper);
        mark.wrapper.remove();
      } else if (mark.addedClass) {
        node.classList.remove('speech-retry');
      }
    }
  };
}
