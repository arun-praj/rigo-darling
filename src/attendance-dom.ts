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
  const result: { checkIn?: string; checkOut?: string } = {};
  for (const badge of [...matching[0].children].slice(1)) {
    const text = badge.textContent?.trim() || '';
    if (!/\d/.test(text)) {
      if (/^(Time|Leave|Check[- ]?in|Check[- ]?out)?$/i.test(text)) continue;
      throw new Error('attendance-badge-unrecognized');
    }
    if (!/^(?:[1-9]|1[0-2]):[0-5]\d\s*[ap](?:m)?$/i.test(text)) throw new Error('attendance-time-unrecognized');
    const classes = badge.querySelector('svg')?.getAttribute('class') || '';
    const isIn = classes.includes('arrow-down-left');
    const isOut = classes.includes('arrow-up-right');
    if (isIn === isOut) throw new Error('attendance-direction-unrecognized');
    const key = isIn ? 'checkIn' : 'checkOut';
    if (result[key]) throw new Error('attendance-direction-ambiguous');
    result[key] = text;
  }
  return result;
}
