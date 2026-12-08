function glyph(symbol) {
  return '<span class="workspace-icon" aria-hidden="true">' + symbol + '</span>';
}

function ticketDocument(ticket) {
  const metadata = [
    ['Status', ticket.status], ['Accountable owner', ticket.owner],
    ['Issue category', ticket.category], ['Location', ticket.location], ['Next update by', ticket.due],
  ];
  return `<article class="ticket-document ux4g-card ux4g-card-outline">
    <div class="ticket-key">${glyph('▤')}${esc(ticket.id)}</div>
    <h1>${esc(ticket.summary)}</h1>
    <dl>${metadata.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value||'—')}</dd></div>`).join('')}</dl>
    ${ticket.department?'<p>'+esc(ticket.department)+' · '+esc(ticket.ref)+'</p>':''}
    ${ticket.linked?btn(ticket.linked,'item/'+ticket.linked):''}
  </article>`;
}

function shareTools({id,status}) {
  const tracking = location.protocol === 'https:' ? '\n'+location.origin+'/#find' : '';
  const text = encodeURIComponent(t('Gram Setu ticket','ग्राम सेतु टिकट')+' '+id+' · '+statusText(status)+tracking);
  return `<details class="share-tools ux4g-accordion__item"><summary class="ux4g-accordion__button">${glyph('↗')}Share update</summary>
    <div class="actions">
      <a class="btn ux4g-btn-outline-primary ux4g-btn-m" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=${text}">WhatsApp</a>
      <a class="btn ux4g-btn-outline-primary ux4g-btn-m" href="sms:?body=${text}">SMS</a>
      <button class="ux4g-btn-text-primary ux4g-btn-m" type="button" data-copy-reference="${esc(id)}">Copy reference</button>
    </div>
  </details>`;
}

function messagePanel(detail) {
  const compose = detail.channels.length
    ? form('notify',select('Channel','channel',detail.channels)+area('Message','body'),'Queue message') : '';
  const log = detail.notifications.map(notification =>
    `<li><strong>${esc(notification.channel)}</strong> · ${statusTag(notification.status)}
       <small>${esc(new Date(notification.at).toLocaleString(lang()+'-IN',{timeZone:'Asia/Kolkata'}))}</small>
       <div>${esc(notification.body)}</div></li>`).join('');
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
  const pending=ticket=>!['Closed','Out of scope','Linked duplicate','Resident confirmed'].includes(ticket.status);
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
  const rows=matching.map(ticket=>`<tr>
    <th scope="row"><a href="#item/${esc(ticket.id)}"><small>${esc(ticket.id)}</small>${esc(ticket.summary)}</a></th>
    <td>${statusTag(ticket.status,ticket.status,overdue(ticket))}</td>
    <td>${esc(ticket.owner||'—')}</td><td><time>${esc(ticket.due||'—')}</time></td>
  </tr>`).join('');
  const counts=`<p class="ticket-count" role="status">${matching.length} / ${tickets.length} · ${t('Pending','लंबित')} ${tickets.filter(pending).length} · ${t('Overdue','समय सीमा पार')} ${tickets.filter(overdue).length}</p>`;
  if (!rows) return counts+'<p>No matching tickets.</p>';
  return counts+`<div class="ux4g-table-responsive queue-table" tabindex="0" role="region" aria-label="${t('Tickets','टिकट')}">
    <table class="ux4g-table ux4g-table-m"><thead><tr>${[t('Tickets','टिकट'),t('Status','स्थिति'),t('Accountable owner','जिम्मेदार अधिकारी'),t('Next update by','अगला अपडेट')].map(h=>'<th scope="col">'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
