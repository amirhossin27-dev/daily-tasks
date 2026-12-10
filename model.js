export const dayNames = ['Mo','Di','Mi','Do','Fr','Sa','So'];
export const key = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
export const date = k => new Date(k+'T12:00:00');
export function shift(k,n) { const d=date(k); d.setDate(d.getDate()+n); return key(d); }
export const weekday = k => (date(k).getDay()+6)%7;
const ordinal = k => Date.parse(k+'T00:00:00Z')/86400000;
export function occurs(t,k) {
  if(k<t.start) return false;
  const r=t.rule, elapsed=ordinal(k)-ordinal(t.start);
  if(!r) return k===t.start;
  if(r.unit==='day') return elapsed%r.every===0;
  if(r.unit==='week') return Math.floor((elapsed+weekday(t.start))/7)%r.every===0 && r.days.includes(weekday(k));
  const a=date(t.start), b=date(k);
  return a.getDate()===b.getDate() && ((b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth())%r.every===0;
}
export function durationLabel(n) {
  return [Math.floor(n/60) ? Math.floor(n/60)+' h' : '', n%60 ? n%60+' min' : ''].filter(Boolean).join(' ');
}
const escapeText = s => s.replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
function fold(line) {
  const chunks=[]; let part='', bytes=0;
  const encoder=new TextEncoder();
  for(const char of line) {
    const size=encoder.encode(char).length;
    if(bytes+size>75) { chunks.push(part); part=' '; bytes=1; }
    part+=char; bytes+=size;
  }
  chunks.push(part); return chunks.join('\r\n');
}
export function calendarFile(t) {
  let first=t.start;
  // The first selected weekday can fall in the next active week.
  if(t.rule?.unit==='week' && !occurs(t,first)) {
    const w=weekday(first), later=t.rule.days.filter(x=>x>w);
    first=shift(first,later.length?Math.min(...later)-w:7*t.rule.every-w+Math.min(...t.rule.days));
  }
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tagesliste//DE','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+t.id+'@daily-tasks','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),'DTSTART:'+first.replaceAll('-','')+'T'+t.time.replace(':','')+'00','SUMMARY:'+escapeText(t.title)];
  if(t.duration) lines.push('DURATION:PT'+t.duration+'M');
  if(t.rule) {
    const r=t.rule, freq={day:'DAILY',week:'WEEKLY',month:'MONTHLY'}[r.unit];
    lines.push('RRULE:FREQ='+freq+';INTERVAL='+r.every+(r.unit==='week'?';WKST=MO;BYDAY='+r.days.map(d=>['MO','TU','WE','TH','FR','SA','SU'][d]).join(','):''));
  }
  if(t.reminder>=0) lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+escapeText(t.title),'TRIGGER:'+(t.reminder?'-PT'+t.reminder+'M':'PT0M'),'END:VALARM');
  lines.push('END:VEVENT','END:VCALENDAR'); return lines.map(fold).join('\r\n')+'\r\n';
}
