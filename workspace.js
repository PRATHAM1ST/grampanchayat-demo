function glyph(symbol) {
  return '<span class="workspace-icon" aria-hidden="true">' + symbol + '</span>';
}

// Preserve original resident/staff wording. Only assign a language when its
// letters use one of this demo's supported scripts; leave mixed text unmarked.
function recordText(value) {
  const text = String(value ?? '');
  const letters = text.match(/\p{Letter}/gu) || [];
  let language = '';
  if (letters.length && letters.every(letter => /\p{Script=Gujarati}/u.test(letter))) language = 'gu';
  else if (letters.length && letters.every(letter => /\p{Script=Devanagari}/u.test(letter))) language = 'hi';
  else if (letters.length && letters.every(letter => /[A-Za-z]/.test(letter)) && !/^[A-Z]{1,6}-[A-Z0-9-]+$/.test(text)) language = 'en';
  return `<span translate="no" data-verbatim dir="auto"${language ? ` lang="${language}"` : ''}>${esc(text)}</span>`;
}

function formatRecordDate(value, {time = false} = {}) {
  if (value === null || value === undefined || value === '') return '—';
  const text = value instanceof Date ? '' : String(value).trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
  if (!(value instanceof Date)) {
    if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(text)) return '—';
    // Date.parse normalizes impossible dates such as 30 February; reject them.
    const [year, month, day] = text.slice(0, 10).split('-').map(Number);
    const calendarDate = new Date(0);
    calendarDate.setUTCFullYear(year, month - 1, day);
    if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) return '—';
  }
  const date = value instanceof Date ? value : new Date(dateOnly ? text + 'T00:00:00+05:30' : text);
  if (Number.isNaN(date.getTime())) return '—';
  const selectedLanguage = lang();
  const locale = ['en', 'hi', 'gu'].includes(selectedLanguage) ? selectedLanguage + '-IN' : 'en-IN';
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
    ...(time && !dateOnly ? {hour: 'numeric', minute: '2-digit'} : {}),
  }).format(date);
}

function ticketFinished(status) {
  // The API currently calls the duplicate state "Linked duplicate".
  return ['Closed', 'Out of scope', 'Linked duplicate', 'Linked as duplicate'].includes(status);
}

function ticketStatusLabel(status) {
  const hindi = {
    'Received': 'प्राप्त', 'Under review': 'समीक्षा में', 'Assigned': 'ज़िम्मेदारी सौंपी गई',
    'In progress': 'काम जारी है', 'Waiting': 'प्रतीक्षा में', 'Referred': 'अन्य कार्यालय को भेजा गया',
    'Work reported complete': 'काम पूरा होने की सूचना मिली', 'Disputed': 'परिणाम पर आपत्ति',
    'Resident confirmed': 'निवासी ने पुष्टि की', 'Closed': 'बंद', 'Reopened': 'फिर से खोला गया',
    'Out of scope': 'सेवा के दायरे से बाहर', 'Linked duplicate': 'समान समस्या से जोड़ा गया',
    'Linked as duplicate': 'समान समस्या से जोड़ा गया',
  };
  return t(status, hindi[status] || status);
}

function ticketCategoryLabel(category) {
  return t(category || '—', ({'Streetlights': 'स्ट्रीट लाइट', 'Drains': 'नालियाँ', 'Sanitation': 'सफ़ाई', 'Water points': 'सार्वजनिक पानी के स्थान'})[category] || category || '—');
}

function ticketDocument(ticket) {
  const finished = ticketFinished(ticket.status);
  const metadata = [
    [t('Status', 'स्थिति'), statusTag(ticket.status, ticketStatusLabel(ticket.status))],
    [t('Accountable owner', 'जिम्मेदार अधिकारी'), recordText(ticket.owner || '—')],
    [t('Issue category', 'समस्या की श्रेणी'), esc(ticketCategoryLabel(ticket.category))],
    [t('Location', 'स्थान'), recordText(ticket.location || '—')],
  ];
  if (finished) {
    const outcome = ticket.status === 'Closed'
      ? t('This case is closed. Check the history for its recorded outcome.', 'यह मामला बंद है। दर्ज परिणाम के लिए इसका इतिहास देखें।')
      : ticket.status === 'Out of scope'
        ? t('This issue is outside the help desk’s scope.', 'यह समस्या सहायता केंद्र की सेवा के दायरे से बाहर है।')
        : t('Follow the linked request for further progress.', 'आगे की प्रगति के लिए संबंधित अनुरोध देखें।');
    metadata.push([t('Outcome', 'परिणाम'), esc(outcome)]);
  } else {
    const due = formatRecordDate(ticket.due);
    metadata.push([t('Next update by', 'अगला अपडेट'), due === '—' ? due : `<time datetime="${esc(ticket.due)}">${esc(due)}</time>`]);
  }
  if (ticket.completedOn) metadata.push([t('Work date', 'काम की तारीख'), esc(formatRecordDate(ticket.completedOn))]);
  return `<article class="ticket-document ux4g-card ux4g-card-outline">
    <div class="ticket-key">${glyph('▤')}${recordText(ticket.id)}</div>
    <h1>${recordText(ticket.summary || ticket.id)}</h1>
    <dl>${metadata.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>
    ${finished ? `<p class="muted">${esc(t('No further update is scheduled.', 'कोई अगला अपडेट निर्धारित नहीं है।'))}</p>` : ''}
    ${ticket.department ? '<p>' + recordText(ticket.department) + (ticket.ref ? ' · ' + recordText(ticket.ref) : '') + '</p>' : ''}
    ${ticket.linked ? btn(t('View linked request', 'संबंधित अनुरोध देखें') + ' · ' + ticket.linked, 'item/' + ticket.linked) : ''}
  </article>`;
}

function shareTools({id,status}) {
  const tracking = location.protocol === 'https:' ? '\n'+location.origin+'/#find' : '';
  const text = encodeURIComponent(t('Gram Setu ticket','ग्राम सेतु टिकट')+' '+id+' · '+statusText(status)+tracking);
  return `<details class="share-tools ux4g-accordion__item"><summary class="ux4g-accordion__button">${glyph('↗')}${esc(t('Share reference and status', 'संदर्भ और स्थिति साझा करें'))}</summary>
    <div class="actions">
      <a class="btn ux4g-btn-outline-primary ux4g-btn-m" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${text}">WhatsApp</a>
      <a class="btn ux4g-btn-outline-primary ux4g-btn-m" href="sms:?body=${text}">SMS</a>
      <button class="ux4g-btn-text-primary ux4g-btn-m" type="button" data-copy-reference="${esc(id)}">${esc(t('Copy reference', 'संदर्भ कॉपी करें'))}</button>
    </div>
  </details>`;
}

function messagePanel(detail) {
  const compose = detail.channels.length
    ? form('notify',select('Channel','channel',detail.channels)+area('Message','body'),'Queue message') : '';
  const log = detail.notifications.map(notification =>
    `<li><strong>${esc(notification.channel)}</strong> · ${statusTag(notification.status)}
       <small>${esc(formatRecordDate(notification.at, {time: true}))}</small>
       <div>${recordText(notification.body)}</div></li>`).join('');
  return `<details class="workspace-disclosure ux4g-accordion__item"><summary class="ux4g-accordion__button">${glyph('✉')}Resident messages · ${detail.notifications.length}</summary>
    ${compose||'<p>Messaging is available when the resident enables updates or messages the desk.</p>'}
    ${log?'<ul class="message-log">'+log+'</ul>':''}
  </details>`;
}

function bindWorkspaceActions(detail) {
  const {id}=detail.row;
  bind('assign',async data=>{
    await api('assign',{id,owner:data.owner});
    message('Ticket assigned');
    await render();
  });
  bind('notify',async data=>{
    const result=await api('notify',{...data,id});
    message(result.status==='Demo only'?'Demo message recorded.':'Message queued.');
    await render();
  });
  document.querySelector('[data-copy-reference]')?.addEventListener('click',async event=>{
    try {
      await navigator.clipboard.writeText(event.currentTarget.dataset.copyReference);
      message('Reference copied.');
    } catch {
      message('Could not copy reference.');
    }
  });
}

function ticketList(tickets, overdue, today) {
  const filter=main.querySelector('[name=ticketfilter]').value;
  const sort=main.querySelector('[name=ticketsort]').value;
  const query=main.querySelector('[name=ticketquery]').value.trim().toLowerCase();
  const pending=ticket=>!ticketFinished(ticket.status)&&ticket.status!=='Resident confirmed';
  const matching=tickets.filter(ticket=>{
    const matches=filter==='All'||filter===ticket.status||(filter==='Pending'&&pending(ticket))
      ||(filter==='Overdue'&&overdue(ticket))||(filter==='Due today'&&ticket.due===today);
    return matches&&[ticket.id,ticket.summary,ticket.owner,ticket.category,ticket.location].join(' ').toLowerCase().includes(query);
  });
  const order={
    'Newest':(a,b)=>b.created.localeCompare(a.created),
    'Oldest':(a,b)=>a.created.localeCompare(b.created),
    'Due date':(a,b)=>(a.due||'9999').localeCompare(b.due||'9999'),
    'Owner':(a,b)=>(a.owner||'').localeCompare(b.owner||''),
  };
  matching.sort(order[sort]);
  const rows=matching.map(ticket=>{
    const due=formatRecordDate(ticket.due);
    const nextUpdate=ticketFinished(ticket.status)
      ? esc(t('No further update is scheduled.', 'कोई अगला अपडेट निर्धारित नहीं है।'))
      : due==='—' ? due : `<time datetime="${esc(ticket.due)}">${esc(due)}</time>`;
    return `<tr>
      <th scope="row"><a href="#item/${esc(ticket.id)}"><span><small>${recordText(ticket.id)}</small>${recordText(ticket.summary || ticket.id)}</span></a>
        <small class="ticket-context">${esc(ticketCategoryLabel(ticket.category))}${ticket.location ? ' · ' + recordText(ticket.location) : ''}</small></th>
      <td>${statusTag(ticket.status,ticketStatusLabel(ticket.status),overdue(ticket))}</td>
      <td>${recordText(ticket.owner||'—')}</td><td>${nextUpdate}</td>
    </tr>`;
  }).join('');
  const counts=`<p class="ticket-count" role="status">${matching.length} / ${tickets.length} · ${t('Pending','लंबित')} ${tickets.filter(pending).length} · ${t('Overdue','समय सीमा पार')} ${tickets.filter(overdue).length}</p>`;
  if (!rows) return counts+'<p>'+esc(t('No matching tickets.', 'कोई मेल खाता टिकट नहीं मिला।'))+'</p>';
  return counts+`<div class="ux4g-table-responsive queue-table" tabindex="0" role="region" aria-label="${t('Tickets','टिकट')}">
    <table class="ux4g-table ux4g-table-m"><thead><tr>${[t('Tickets','टिकट'),t('Status','स्थिति'),t('Accountable owner','जिम्मेदार अधिकारी'),t('Next update by','अगला अपडेट')].map(h=>'<th scope="col">'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
