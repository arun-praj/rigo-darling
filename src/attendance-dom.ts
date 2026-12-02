/** Runs in the page as well as fixture tests; keep this function self-contained. */
export function readAttendanceDom(target: { day: number; weekday: string }): { checkIn?: string; checkOut?: string } {
  const headings = [...document.querySelectorAll('h1, h2, h3')].filter(e => /^my\s+time\s+and\s+attendance$/i.test(e.textContent?.trim() || ''));
  if (headings.length !== 1) throw new Error('attendance-heading-missing-or-ambiguous');
  const dateParts = (row: Element) => {
    // RigoHR sometimes renders the day and weekday as separate paragraphs and sometimes as one text label.
    const label = row.firstElementChild;
    const paragraphs = [...(label?.querySelectorAll('p') || [])].map(e => e.textContent?.trim() || '').filter(Boolean);
    const text = (paragraphs.length === 2 ? paragraphs.join(' ') : label?.textContent || '').trim().replace(/\s+/g, ' ');
    const match = /^(\d{1,2})\s+(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/i.exec(text);
    return match ? { day: Number(match[1]), weekday: match[2] } : undefined;
  };
  let matching: Element[] = [];
  for (let scope = headings[0].parentElement; scope; scope = scope.parentElement) {
    const semanticRows = [...scope.querySelectorAll('[dir="row"], [role="row"]')];
    const dateRows = [...scope.querySelectorAll('*')].filter(row => row.children.length > 1 && dateParts(row));
    const rows = [...new Set([...semanticRows, ...dateRows])];
    matching = rows.filter(row => {
      const parts = dateParts(row);
      return parts?.day === target.day && parts.weekday.toLowerCase() === target.weekday.toLowerCase();
    });
    if (matching.length) break;
  }
  if (matching.length !== 1) throw new Error(matching.length ? 'date-row-ambiguous' : 'date-row-not-found');
  const normalizeText = (value: string) => value.normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim();
  const badgeTexts = [...matching[0].children].slice(1).flatMap(badge => {
    const values: string[] = [];
    const walker = document.createTreeWalker(badge, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement?.closest('svg, [hidden], [aria-hidden="true"], [role="tooltip"], [data-part="content"]')) {
        const value = normalizeText(node.textContent || '');
        if (value) values.push(value);
      }
    }
    return values;
  });
  const timePattern = /^(?:[1-9]|1[0-2]):[0-5]\d\s*[ap](?:m)?$/i;
  const remainingText = badgeTexts.join(' ')
    .replace(/(?:[1-9]|1[0-2]):[0-5]\d\s*[ap](?:m)?/gi, '')
    .replace(/\b(?:check\s*[- ]?\s*in|check\s*[- ]?\s*out|leave|time)\b/gi, '')
    .replace(/[\s.,:;|/\\-]+/g, '');
  if (remainingText) throw new Error(/\d/.test(remainingText) ? 'attendance-time-unrecognized' : 'attendance-badge-unrecognized');
  const timeElements = [...matching[0].querySelectorAll('*')].filter(element => timePattern.test(normalizeText(element.textContent || '')) && ![...element.children].some(child => timePattern.test(normalizeText(child.textContent || ''))));
  const result: { checkIn?: string; checkOut?: string } = {};
  for (const element of timeElements) {
    const text = normalizeText(element.textContent || '');
    let classes = '';
    for (let parent = element.parentElement; parent && parent !== matching[0]; parent = parent.parentElement) {
      const arrows = [...parent.querySelectorAll('svg')].map(svg => svg.getAttribute('class') || '').filter(value => value.includes('arrow-down-left') || value.includes('arrow-up-right'));
      if (arrows.length) {
        if (arrows.length !== 1) throw new Error('attendance-direction-unrecognized');
        classes = arrows[0];
        break;
      }
    }
    const isIn = classes.includes('arrow-down-left');
    const isOut = classes.includes('arrow-up-right');
    if (isIn === isOut) throw new Error('attendance-direction-unrecognized');
    const key = isIn ? 'checkIn' : 'checkOut';
    if (result[key]) throw new Error('attendance-direction-ambiguous');
    result[key] = text;
  }
  return result;
}
