const main=document.querySelector('main'), nav=document.querySelector('nav');
const lang=()=>['gu','en','hi'].includes(localStorage.getItem('gramsetu.language'))?localStorage.getItem('gramsetu.language'):'gu';
const hi=()=>lang()==='hi';
const t=(en,hindi)=>hi()?(hiStrings[en]||hindi||en):lang()==='gu'?localize(en):en;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(s,to,cls='')=>`<a class="btn ux4g-btn-m ${cls==='primary'?'ux4g-btn-primary':'ux4g-btn-outline-primary'} ${cls}" href="#${esc(to)}">${esc(s)}</a>`;
const input=(label,name,type='text',required=true,value='')=>`<label class="ux4g-input-container"><span class="ux4g-label-m-strong">${esc(label)}</span><span class="ux4g-input ux4g-input-m"><input class="ux4g-input-input" name="${name}" type="${type}" ${type==='tel'?'inputmode="tel" autocomplete="tel"':''} ${required?'required':''} value="${esc(value)}"></span></label>`;
const select=(label,name,opts,chosen='')=>`<label><span class="ux4g-label-m-strong">${esc(label)}</span><select class="ux4g-form-select ux4g-form-select-m" name="${name}">${opts.map(o=>`<option value="${esc(o)}" ${o===chosen?'selected':''}>${esc(hi()?({'Mine':'मेरा','Family member':'परिवार के सदस्य का','Other':'किसी और का','Ask for me first':'पहले मुझसे बात करें','Yes':'हाँ'}[o]||o):o)}</option>`).join('')}</select></label>`;
const area=(label,name,required=true)=>`<label class="ux4g-textarea-container"><span class="ux4g-label-m-strong">${esc(label)}</span><span class="ux4g-textarea ux4g-textarea-m"><textarea class="ux4g-textarea-input" name="${name}" ${required?'required':''} maxlength="3000"></textarea></span></label>`;
const check=label=>`<label class="check ux4g-checkbox ux4g-checkbox-m"><input class="ux4g-checkbox-input" required type="checkbox" name="confirmed"><span class="ux4g-checkbox-control" aria-hidden="true"><span class="ux4g-checkmark"></span></span><span class="ux4g-checkbox-label">${esc(label)}</span></label>`;
const submit=s=>`<button class="btn ux4g-btn-m ux4g-btn-primary primary" type="submit">${esc(s)}</button>`;
const audio=(clip='',text='')=>`<button class="audio btn ux4g-btn-m ux4g-btn-outline-primary" type="button" data-audio="${clip}" data-speech="${esc(text)}" aria-pressed="false"><svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/></svg> <span>${t('Read aloud','पढ़कर सुनाएँ')}</span></button>`;
const back=(to='home')=>`<a class="back ux4g-breadcrumb-link" href="#${to}">← ${t('Back','वापस')}</a>`;
const card=(icon,title,desc,url)=>`<a class="tile ux4g-card ux4g-card-outline" href="#${url}"><span class="icon" aria-hidden="true">${icon}</span><h3>${title}</h3><p>${desc}</p></a>`;
let cats=['Streetlights','Drains','Sanitation','Water points'], people=['Ravi','Meera','Anita','Suman'];
const endCalls=['Completed','Wrong number','Emergency redirected','Cancelled','Information only','No actionable issue','Unreachable'];
let access='',board=null,receipt=null,routeVersion=0,serviceMode=null,intakeDraft=null;
const callTitle=()=>t('Request a call');
const titles={'Queued':['We received your request','आपका अनुरोध मिल गया है'],'Scheduled':['We will call you','हम आपको फ़ोन करेंगे'],'Received':['Your problem has been recorded','आपकी समस्या दर्ज हो गई है'],'Under review':['The office is reviewing your problem','कार्यालय आपकी समस्या देख रहा है'],'Assigned':['Someone is responsible for this','आपकी समस्या की ज़िम्मेदारी सौंप दी गई है'],'In progress':['Work is being done','काम चल रहा है'],'Waiting':['There is a delay','काम में देरी है'],'Referred':['Another office needs to handle this','यह समस्या दूसरे कार्यालय को भेजी गई है'],'Work reported complete':['The office says the work is complete','कार्यालय के अनुसार काम पूरा हुआ है'],'Disputed':['You told us the problem is still there','आपने बताया कि समस्या अभी भी है'],'Resident confirmed':['You confirmed it is fixed','आपने ठीक होने की पुष्टि की'],'Closed':['This case is closed','यह मामला बंद हो गया है'],'Reopened':['The case is open again','मामला फिर से खोला गया है']};
const statusText=s=>titles[s]?t(...titles[s]):s;
function statusTag(status, label=status, overdue=false) {
  let tone='neutral';
  if (overdue || ['Disputed','Unreachable'].includes(status)) tone='error';
  else if (['Closed','Work reported complete','Resident confirmed','Completed'].includes(status)) tone='success';
  else if (['Waiting','Scheduled','Queued'].includes(status)) tone='warning';
  else if (['Assigned','In progress','Connected'].includes(status)) tone='info';
  return `<span class="ux4g-tag ux4g-tag-s ux4g-tag-tonal-${tone}"><span class="ux4g-tag-text">${esc(label)}</span></span>`;
}
function message(s){const n=document.querySelector('#notice');n.textContent=lang()==='gu'?localize(s):s;n.className='show ux4g-alert ux4g-alert-info';clearTimeout(message.timer);message.timer=setTimeout(()=>n.className='',6500)}
async function postApi(path, data) {
  const response = await fetch('/api/' + path, {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)
  });
  if (!response.ok && !response.headers.get('content-type')?.includes('application/json')) {
    throw Error(t('Service unavailable. Please try again.', 'सेवा उपलब्ध नहीं है। फिर से प्रयास करें।'));
  }
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
let modeRequest;
async function api(action, data = {}) {
  modeRequest ??= postApi('mode', {}).catch(error => { modeRequest = null; throw error; });
  const mode = await modeRequest;
  if (action === 'mode') return mode;
  if (!mode.browserDemo) return postApi(action, data);

  const key = 'gramsetu.demo.v1';
  const transact = async () => {
    const workspace = JSON.parse(localStorage.getItem(key));
    const role = sessionStorage.getItem(key + '.role') || '';
    const reply = await postApi('demo', {action, data, workspace, role});
    if (reply.workspace) localStorage.setItem(key, JSON.stringify(reply.workspace));
    if (action === 'login') sessionStorage.setItem(key + '.role', data.role);
    if (action === 'logout') sessionStorage.removeItem(key + '.role');
    return reply.result;
  };
  // Older browsers can still use the demo; supported browsers serialize tabs.
  return navigator.locks?.request ? navigator.locks.request(key, transact) : transact();
}
function panel(title,content){return `<section class="panel ux4g-card ux4g-card-outline"><h2 class="ux4g-card-title">${esc(title)}</h2>${content}</section>`}
function narrow(title,content,to='home'){main.innerHTML=`<div class="narrow">${back(to)}<h1>${esc(title)}</h1>${content}</div>`}
function form(id,body,action){return `<form id="${id}" class="panel ux4g-card ux4g-card-outline">${body}<div class="actions">${submit(action)}</div></form>`}
function showFormError(formElement, error, field = null) {
  formElement.querySelector('.form-error')?.remove();
  const notice = document.createElement('p');
  notice.id = formElement.id + '-error';
  notice.className = 'ux4g-alert ux4g-alert-error form-error';
  notice.setAttribute('role', 'alert');
  notice.tabIndex = -1;
  notice.textContent = t(error, ({
    'Incorrect or expired OTP.': 'OTP गलत है या उसकी समय सीमा समाप्त हो गई है।',
    'Enter a valid 10-digit mobile number.': 'मान्य 10 अंकों का मोबाइल नंबर डालें।'
  })[error] || error);
  formElement.querySelector('.actions').before(notice);
  if (field) {
    field.setAttribute('aria-invalid', 'true');
    if (field.dataset.previousDescription === undefined) field.dataset.previousDescription = field.getAttribute('aria-describedby') || '';
    field.setAttribute('aria-describedby', [...new Set([...field.dataset.previousDescription.split(/\s+/), notice.id].filter(Boolean))].join(' '));
    field.focus();
  } else notice.focus();
}
function bind(id, fn) {
  const f = document.getElementById(id);
  if (!f) return;
  const draft = ['issue','update','attempt'].includes(id) ? 'gramsetu.draft.'+board?.actor+location.hash+id : '';
  if (draft) { f.dataset.draftKey=draft; restoreDraft(f, draft); }
  const nonce = crypto.randomUUID();
  f.onsubmit = async event => {
    event.preventDefault();
    if (f.getAttribute('aria-busy') === 'true') return;
    f.querySelector('.form-error')?.remove();
    const phone = f.elements.namedItem('phone');
    if (phone && !normalizeMobile(phone.value)) {
      showFormError(f, 'Enter a valid 10-digit mobile number.', phone);
      return;
    }
    const button = f.querySelector('[type=submit]');
    const oldLabel = button.textContent;
    const language = document.querySelector('#language');
    const data = {...Object.fromEntries(new FormData(f)), nonce};
    if (phone) data.phone = normalizeMobile(phone.value);
    button.disabled = true;
    button.textContent = t('Sending…');
    f.setAttribute('aria-busy', 'true');
    if (language) language.disabled = true;
    try {
      await fn(data, f);
      if (draft) sessionStorage.removeItem(draft);
    } catch (error) {
      showFormError(f, error.message, error.message === 'Enter a valid 10-digit mobile number.' ? phone : null);
    } finally {
      button.disabled = false;
      button.textContent = oldLabel;
      f.removeAttribute('aria-busy');
      if (language?.isConnected) language.disabled = false;
    }
  };
}
function clearFormDraft(formElement) {
  if (formElement?.dataset.draftKey) sessionStorage.removeItem(formElement.dataset.draftKey);
}
function mobileField(value = '') {
  return `<div class="form-section">${input(t('Mobile number'), 'phone', 'tel', true, value)}
    <p class="form-hint" id="phone-hint">${t('Enter a 10-digit Indian mobile number. +91, Gujarati and Hindi digits are also accepted.')}</p></div>`;
}
function attachPhoneHint() {
  main.querySelector('[name=phone]')?.setAttribute('aria-describedby', 'phone-hint');
}
function go(route){if(location.hash==='#'+route)render();else location.hash=route}
function home() {
  const serviceIcon = paths => `<svg aria-hidden="true" focusable="false" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const services = [
    [serviceIcon('<path d="M12 9v12M8 21h8M8 3h8l2 6H6l2-6Z"/><path d="M3 9H2m20 0h-1M5 4 4 3m16 0-1 1"/>'), 'Streetlights', 'A light is broken or not working.'],
    [serviceIcon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 8v8m5-8v8m5-8v8"/>'), 'Drains', 'A drain is blocked or overflowing.'],
    [serviceIcon('<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'), 'Sanitation', 'Rubbish has not been collected.'],
    [serviceIcon('<path d="M12 3c-2 4-7 8-7 12a7 7 0 0 0 14 0c0-4-5-8-7-12Z"/><path d="M8 15a4 4 0 0 0 4 4"/>'), 'Water points', 'A public water point needs attention.']
  ];
  main.innerHTML = `<div class="hero">
    <article>
      <span class="place hero-eyebrow">${t('Navapura Gram Panchayat')}</span>
      <h1>${t('Need help with a village problem?')}</h1>
      <p>${t('Tell us how to reach you. The Panchayat help team can listen, record the problem and help you follow its progress.')}</p>
      <div class="actions hero-actions">${btn(callTitle(), 'request', 'primary')}${btn(residentTitle(), 'find')}</div>
      ${audio('home')}
    </article>
    <img class="village-photo" src="/assets/village.webp" alt="" width="1050" height="700" fetchpriority="high">
  </div>
  <section aria-labelledby="services-heading">
    <h2 id="services-heading">${t('What can we help with?')}</h2>
    <p class="intro-copy">${t('Start with a call request for these everyday village issues.')}</p>
    <div class="service-grid">${services.map(([icon, title, description]) => `<a class="service-card" href="#request"><span class="icon" aria-hidden="true">${icon}</span><div><h3>${ticketCategoryLabel(title)}</h3><p>${t(description)}</p></div></a>`).join('')}</div>
  </section>
  <section class="how-it-works" aria-labelledby="how-heading">
    <h2 id="how-heading">${t('How it works')}</h2>
    <ol class="steps">
      <li><div class="step-copy"><strong>${callTitle()}</strong><p>${t('Share a mobile number and the language you prefer.')}</p></div></li>
      <li><div class="step-copy"><strong>${t('Explain the problem')}</strong><p>${t('Staff confirm the details and record an issue ticket when needed.')}</p></div></li>
      <li><div class="step-copy"><strong>${t('Check the progress')}</strong><p>${t('See updates and tell us whether the problem is fixed.')}</p></div></li>
    </ol>
  </section>
  <section class="help-strip"><div><h2>${t('Need a hand using this service?')}</h2><p>${t('Find contact options and guidance for using a shared phone.')}</p></div>${btn(t('Get help'), 'help')}</section>`;
}
async function request() {
  const version=routeVersion;
  const mode = await api('mode');
  const settings = await api('help');
  if(version!==routeVersion)return;
  const expectation = mode.demo ? t('This is a practice request. No real callback will be made.')
    : settings.responseTime || t('The office has not published a callback response time. Your preferred time is a request, not a confirmed appointment.');
  const channels = mode.messagingMode === 'demo' ? ['SMS','WhatsApp'] : mode.messagingChannels || [];
  const body = `<p class="intro-copy">${t('You can explain the problem when we call. Only your mobile number and call language are needed.')}</p>
    ${audio('request')}
    <p class="required-note">${t('Mobile number is required. Contact preferences and the note are optional.')}</p>
    ${mobileField()}
    ${select(t('Preferred call language'), 'language', ['ગુજરાતી','हिन्दी','English'], {gu:'ગુજરાતી',hi:'हिन्दी',en:'English'}[lang()])}
    <details class="optional contact-preferences ux4g-accordion__item" data-disclosure="contact">
      <summary class="ux4g-accordion__button">${t('Contact preferences and safety (optional)')}</summary>
      <p class="form-hint">${t('Using a shared phone? Tell staff who they may speak to and when it is safe to call.')}</p>
      <div class="form-section"><h3>${t('Safe contact')}</h3>
        ${select(t('Whose phone is this?'), 'shared', ['Mine','Family member','Other'])}
        ${select(t('May we mention the issue to whoever answers?'), 'safe', ['Ask for me first','Yes'])}
      </div>
      <div class="form-section"><h3>${t('Time and location')}</h3>
        ${input(t('Preferred callback time (optional)'), 'window', 'text', false)}
        <p class="form-hint">${t('For example, weekdays after 5 pm. This is a preference, not an appointment.')}</p>
        ${input(t('Hamlet or locality (optional)'), 'hamlet', 'text', false)}
      </div>
      <div class="form-section">${select(t('Update messages (optional)'), 'notify', ['None', ...channels])}
        <p id="notify-hint" class="form-hint">${t('Message updates need permission to mention the issue. Choose Yes above to enable them.')}</p>
        ${mode.messagingMode === 'demo' ? `<p class="form-hint">${t('SMS and WhatsApp updates are simulated in this demo.')}</p>` : ''}
      </div>
    </details>
    <details class="optional ux4g-accordion__item" data-disclosure="description">
      <summary class="ux4g-accordion__button">${t('Add a short note (optional)')}</summary>
      <p class="form-hint" id="description-hint">${t('You may describe the issue now. Staff will still need to confirm it; this note does not create a ticket.')}</p>
      <label class="ux4g-textarea-container"><span class="ux4g-label-m-strong">${t('What would you like help with?')}</span><span class="ux4g-textarea ux4g-textarea-m"><textarea class="ux4g-textarea-input" name="description" maxlength="1000" rows="4" aria-describedby="description-hint description-count"></textarea></span></label>
      <p class="form-hint" id="description-count">0 / 1,000</p>
    </details>
    <div class="notice-box info expectations"><h3>${t('What happens next?')}</h3><p>${mode.demo || !settings.responseTime ? esc(expectation) : recordText(expectation)}</p></div>
    <p class="form-hint">${mode.demo ? t('Use sample details. This demo saves your entries, so do not include private information.') : t('Your number and contact preferences are shown to authorised staff so they can respond. Only share details needed for this request.')}</p>`;
  narrow(callTitle(), form('intake', body, callTitle()) + `<p>${t('Need help before you start?')} <a href="#help">${t('View contact options')}</a></p>`);
  attachPhoneHint();
  const f = main.querySelector('#intake');
  const counter = f.querySelector('#description-count');
  const count = () => { counter.textContent = f.elements.description.value.length.toLocaleString(lang()+'-IN') + ' / ' + (1000).toLocaleString(lang()+'-IN'); };
  const syncNotifications = () => {
    const available = channels.length > 0;
    f.elements.notify.disabled = !available || f.elements.safe.value !== 'Yes';
    if (f.elements.notify.disabled) f.elements.notify.value = 'None';
    document.querySelector('#notify-hint').textContent = t(!available ? 'Automatic messages are not configured. You can still request a call.' : f.elements.safe.value === 'Yes' ? 'Choose whether staff may send updates about this issue.' : 'Message updates need permission to mention the issue. Choose Yes above to enable them.');
  };
  f.elements.notify.setAttribute('aria-describedby', 'notify-hint');
  f.elements.safe.addEventListener('change', syncNotifications);
  if (intakeDraft) restoreViewState(main, intakeDraft);
  syncNotifications(); count();
  const save = () => { if (!f.isConnected) return; count(); intakeDraft = captureViewState(main); };
  f.addEventListener('input', save);
  f.addEventListener('change', save);
  for (const detail of f.querySelectorAll('details')) detail.addEventListener('toggle', save);
  bind('intake', async data => {
    receipt = await api('request', data);
    access = receipt.code;
    residentPhone = data.phone;
    pendingOtp = null;
    intakeDraft = null;
    if (residentToken() && sessionStorage.getItem(residentKey+'.phone') !== data.phone) sessionStorage.removeItem(residentKey);
    go('receipt');
  });
}
function receiptActions() {
  return `<div class="actions">${btn(residentTitle(), 'find', 'primary')}<button class="btn ux4g-btn-m ux4g-btn-outline-primary" type="button" id="copy-receipt">${t('Copy reference')}</button></div>`;
}
function bindReceiptCopy() {
  document.querySelector('#copy-receipt')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(receipt.id); message(t('Reference copied.')); }
    catch { message(t('Select and copy the reference above.')); }
  });
}
function legacyReceipt() {
  if (!receipt) return go('find');
  const recovered = !receipt.phone;
  narrow(t(recovered ? 'Your private access code was updated' : 'Your call request is saved'), `<section class="panel receipt-card">
    <span class="demo-badge">${t(recovered ? 'Access code updated' : 'Call request received')}</span>
    <h2>${t('Save this reference')}</h2><p class="ref receipt-ref" translate="no">${esc(receipt.id)}</p>
    ${receipt.phone ? `<p>${recordText(receipt.phone)} · ${recordText(receipt.language)}</p>` : ''}
    <p>${t('Keep your reference above and this private access code to check updates.')}</p>
    <strong class="ref" translate="no">${esc(receipt.code)}</strong>
    ${recovered ? '' : `<p>${t('A call request is not yet an issue ticket. Staff can record a ticket after confirming the problem.')}</p>`}
    <div class="actions">${btn(t('Check this request'), 'track/'+receipt.id, 'primary')}<button class="btn ux4g-btn-m ux4g-btn-outline-primary" type="button" id="copy-receipt">${t('Copy reference')}</button></div>
    ${audio('receipt')}
  </section>`);
  bindReceiptCopy();
}
function legacyFind(){narrow(t('Check my request','मेरा अनुरोध देखें'),form('lookup',input(t('Callback or ticket reference','अनुरोध या टिकट नंबर'),'id')+input(t('Private access code','निजी कोड'),'code','password')+btn(t('Need help finding your code?','कोड ढूँढने में मदद चाहिए?'),'help'),t('Show my updates','मेरे अपडेट देखें')));bind('lookup',async d=>{await api('track',d);access=d.code;go('track/'+d.id.trim().toUpperCase())})}
const residentKey = 'gramsetu.residentToken';
let residentPhone = '', pendingOtp = null;
const residentTitle = () => t('Check my request','मेरा अनुरोध देखें');
const residentToken = () => sessionStorage.getItem(residentKey) || '';
async function success() {
  const version=routeVersion;
  if (!receipt) return go('find');
  const mode=await api('mode');
  if(version!==routeVersion)return;
  if (!mode.demo) return legacyReceipt();
  narrow(t('Your call request is saved'), `<section class="panel receipt-card">
    <span class="demo-badge">${t('Call request received')}</span>
    <h2>${t('Save this reference')}</h2><p class="ref receipt-ref" translate="no">${esc(receipt.id)}</p>
    <p>${recordText(receipt.phone)} · ${recordText(receipt.language)}</p>
    <p>${t('A call request is not yet an issue ticket. Staff can record a ticket after confirming the problem.')}</p>
    <div class="notice-box info"><p>${t('This is a practice request. No real callback will be made.')}</p></div>
    ${receiptActions()}${audio('receipt')}
  </section>`);
  bindReceiptCopy();
}
async function find() {
  const version=routeVersion;
  const mode = await api('mode');
  if(version!==routeVersion)return;
  if (!mode.demo) return legacyFind();
  if (residentToken()) {
    try {
      const home = await api('residentHome',{residentToken:residentToken()});
      if(version!==routeVersion)return;
      if (location.hash.startsWith('#find') || location.hash.startsWith('#track')) residentDashboard(home);
      return;
    } catch (err) {
      if (err.message !== 'Please verify your mobile number again.') throw err;
      sessionStorage.removeItem(residentKey);
    }
  }
  if (pendingOtp) return otpForm();
  narrow(residentTitle(),form('resident-phone',
    mobileField(residentPhone)+
    '<p>'+t('Use the mobile number on your callback request.','अपने कॉल अनुरोध वाला मोबाइल नंबर डालें।')+'</p>',
    t('Get demo SMS OTP','डेमो SMS OTP प्राप्त करें'))+
    (mode.browserDemo ? '<button class="btn ux4g-btn-m ux4g-btn-outline-primary" id="sample-resident">'+t('Try sample resident','उदाहरण निवासी के रूप में देखें')+' · 6000000000</button>' : ''));
  attachPhoneHint();
  bind('resident-phone', d=>sendOtp(d.phone));
  const sample = document.querySelector('#sample-resident');
  if (sample) sample.onclick=()=>{const f=document.querySelector('#resident-phone');f.elements.phone.value='6000000000';f.requestSubmit()};
}
async function sendOtp(phone) {
  pendingOtp = await api('requestOtp',{phone});
  residentPhone = pendingOtp.phone;
  await render();
}
function otpForm() {
  narrow(t('Verify mobile number','मोबाइल नंबर सत्यापित करें'),form('resident-verify',
    '<p class="form-hint">'+t('No SMS is sent. Enter the sample code shown below to explore the demo.')+'</p>'+
    '<p>'+t('Demo SMS for','डेमो SMS इस नंबर के लिए')+' <b>+91 '+esc(residentPhone)+'</b></p>'+
    '<p class="otp-preview ux4g-alert ux4g-alert-info"><strong>'+esc(pendingOtp.demoOtp)+'</strong> · '+t('Valid for 5 minutes','5 मिनट के लिए मान्य')+'</p>'+
    `<label class="ux4g-otp"><span class="ux4g-otp-label">${t('Enter the six-digit OTP','छह अंकों का OTP डालें')}</span>
      <span class="otp-entry ux4g-otp-group">
        <input name="otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" minlength="6" required>
        ${Array.from({length:6},()=>'<span class="ux4g-input ux4g-otp-slot" aria-hidden="true"></span>').join('')}
      </span></label>`,
    t('Verify and view requests','सत्यापित करें और अनुरोध देखें'))+
    form('resend-otp','',t('Resend OTP','OTP दोबारा पाएँ'))+
    '<button class="btn ux4g-btn-outline-neutral ux4g-btn-m" id="change-phone">'+t('Change mobile number','मोबाइल नंबर बदलें')+'</button>');
  const otp=document.querySelector('.otp-entry input');
  const slots=document.querySelectorAll('.otp-entry .ux4g-otp-slot');
  const syncSlots=()=>slots.forEach((slot,i)=>{
    slot.textContent=otp.value[i]||'';
    slot.classList.toggle('ux4g-otp-focus',document.activeElement===otp && i===Math.min(otp.selectionStart,5));
  });
  for(const event of ['input','focus','blur','keyup','click','select']) otp.addEventListener(event,syncSlots);
  bind('resend-otp',()=>sendOtp(residentPhone));
  document.querySelector('#change-phone').onclick=()=>{pendingOtp=null;go('find')};
  bind('resident-verify',async d=>{
    const {token}=await api('verifyOtp',{phone:residentPhone,otp:d.otp});
    sessionStorage.setItem(residentKey,token);sessionStorage.setItem(residentKey+'.phone',residentPhone);
    pendingOtp=null;
    go('find');
  });
}
function residentDashboard(home) {
  const group = (label, rows, empty) => panel(label+' ('+rows.length+')', rows.length ? rows.map(row =>
    `<a class="row ux4g-card ux4g-card-outline" href="#track/${esc(row.id)}"><div class="line"><strong>${recordText(row.summary||row.hamlet||t('Callback request'))}</strong>${statusTag(row.status,statusText(row.status))}</div>
      <small>${esc(row.id)}${row.callback ? ' · '+esc(row.callback) : ''}${row.due&&!ticketFinished(row.status) ? ' · '+t('Next update by')+' '+esc(formatRecordDate(row.due)) : ''}</small></a>`).join('') : `<p>${empty}</p>`);
  narrow(residentTitle(), `<div class="line"><span translate="no">+91 ${esc(home.phone)}</span><button class="btn ux4g-btn-outline-neutral ux4g-btn-m" id="resident-out">${t('Sign out')}</button></div>`+
    group(t('Tickets'),home.tickets,t('No tickets yet.'))+
    group(t('Callback requests'),home.calls,t('No callback requests yet.'))+btn(callTitle(),'request','primary'));
  document.querySelector('#resident-out').onclick = async () => {
    const token=residentToken();
    sessionStorage.removeItem(residentKey);sessionStorage.removeItem(residentKey+'.phone');residentPhone='';pendingOtp=null;
    try {await api('residentLogout',{residentToken:token})} finally {go('find')}
  };
}
function timeline(events, staff=false) {
  const comparable = value => String(value||'').trim().toLowerCase().replace(/[.!।]+$/u,'');
  return `<div class="timeline ux4g-timeline">${events.map(event => {
    const state = staff ? event.state.status : event.state;
    const heading = staff ? ticketStatusLabel(state) : statusText(state);
    const duplicate = [state,heading,statusText(state)].some(value => comparable(value)===comparable(event.note));
    return `<article class="ux4g-timeline-step ux4g-timeline-content">
      <small><time datetime="${esc(event.at)}">${esc(formatRecordDate(event.at,{time:true}))}</time>${staff ? ' · '+recordText(event.actor)+' · '+t(event.public?'Resident-visible':'Internal') : ''}</small>
      <strong>${esc(heading)}</strong>${event.note&&!duplicate ? `<div>${recordText(event.note)}</div>` : ''}
      ${event.image ? `<details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">${t('Photo evidence')}</summary><img alt="${t('Work photo')}" style="max-width:100%" src="data:image/jpeg;base64,${esc(event.image)}"></details>` : ''}
      ${staff&&event.state.owner ? `<small>${t('Owner')} · ${recordText(event.state.owner)}</small>` : ''}
    </article>`;
  }).join('')}</div>`;
}
function relatedLink(record, destination='track') {
  return `<a class="row ux4g-card ux4g-card-outline" href="#${destination}/${esc(record.id)}"><div class="line"><strong>${recordText(record.title||record.summary||t('Callback request'))}</strong>${record.status?statusTag(record.status,ticketStatusLabel(record.status)):''}</div><small>${esc(record.id)}</small></a>`;
}
async function tracking(id) {
  const version=routeVersion;
  const demo=(await api('mode')).demo;
  if(version!==routeVersion)return;
  if ((demo&&!residentToken())||(!demo&&!access)) return find();
  const auth=demo?{residentToken:residentToken()}:{code:access};
  let record;
  try { record=await api('track',{id,...auth}); }
  catch(error) {
    if(demo&&error.message==='Please verify your mobile number again.') {sessionStorage.removeItem(residentKey);return find();}
    throw error;
  }
  if(version!==routeVersion)return;
  const finished=ticketFinished(record.status);
  const due=record.due&&!finished ? `<p>${t('Next update by')} <strong>${esc(formatRecordDate(record.due))}</strong></p>` : '';
  const title=record.title==='Callback request'?esc(t('Callback request')):recordText(record.title);
  let next='';
  if(finished) next=`<p>${t('No further update is scheduled.')}</p>`;
  else if(id.startsWith('CB-')&&['Queued','Scheduled','Connected'].includes(record.status)) next=`<p>${t('This is a call request. An issue ticket will appear after staff confirm and record the problem.')}</p>`;
  let feedback='';
  if(record.status==='Work reported complete') feedback=form('feedback',`<h2>${t('Is the problem fixed?')}</h2><p>${t('Tell the office whether the reported work solved your problem.')}</p>`+
    select(t('Your response'),'choice',['Fixed','Partly fixed','Still there','Call me'])+area(t('Tell us more (optional)'),'reason',false)+check(t('I confirm this response')),t('Send feedback'));
  const related=(record.relatedRecords||[...record.tickets,...(record.followups||[])].map(reference=>({id:reference}))).filter(item=>item.id!==id);
  narrow(statusText(record.status), `<section class="panel ux4g-card ux4g-card-outline"><h2>${title}</h2><span class="ref" translate="no">${esc(id)}</span>${record.location?`<p>${recordText(record.location)}</p>`:''}${due}${next}${audio({'Work reported complete':'complete',Disputed:'disputed','In progress':'progress'}[record.status]||'track',statusText(record.status))}</section>`+
    feedback+panel(t('Your updates'),timeline(record.history))+
    (related.length?panel(t('Related requests and tickets'),related.map(item=>relatedLink(item)).join('')):'')+
    (['Queued','Scheduled'].includes(record.status)?form('cancel',check(t('I want to cancel this callback')),t('Cancel callback')):'')+btn(t('Get help'),'help'),'find');
  for(const action of ['feedback','cancel']) bind(action,async data=>{await api(action,{...data,id,...auth});await render();});
}
async function help() {
  const version=routeVersion;
  const [settings,mode]=await Promise.all([api('help'),api('mode')]);
  if(version!==routeVersion)return;
  const telephone=String(settings.number||'').replace(/[^+0-9]/g,'');
  const configured=!!(settings.desk||settings.hours||settings.number);
  const contact=(label,value)=>`<div class="contact-item"><h3>${t(label)}</h3><p>${value||t('Not published')}</p></div>`;
  const contacts=`<div class="contact-grid">
    ${contact('Office or help desk',settings.desk?recordText(settings.desk):'')}
    ${contact('Opening hours',settings.hours?recordText(settings.hours):'')}
    ${contact('Phone',telephone?`<a href="tel:${esc(telephone)}">${recordText(settings.number)}</a>`:'')}
  </div>`;
  const textRoutes=[settings.whatsapp?`<a class="btn ux4g-btn-outline-primary ux4g-btn-m" href="https://wa.me/${esc(settings.whatsapp.replace(/\D/g,''))}" target="_blank" rel="noopener noreferrer">${t('Message on WhatsApp')}</a>`:'',settings.sms?`<a class="btn ux4g-btn-outline-primary ux4g-btn-m" href="sms:${esc(settings.sms)}">${t('Send an SMS')}</a>`:''].join('');
  narrow(t('How can we help?'),`<p class="intro-copy">${t('Get help requesting a call, finding a reference or choosing a safe way to stay in touch.')}</p>`+
    panel(t('Contact the help desk'), (!configured?`<p class="notice-box info empty-contact">${t(mode.demo?'Office contact details have not been configured for this demo.':'The office has not added its contact details yet.')}</p>`:'')+contacts+
      `<h3>${t('Callback response time')}</h3><p>${settings.responseTime?recordText(settings.responseTime):t('The office has not published a callback response time.')}</p><div class="actions">${btn(callTitle(),'request','primary')}</div>`)+
    panel(t('Prefer to write or need assistance?'),textRoutes?`<p>${t('Use a configured text contact below. These links open your messaging app; nothing is sent automatically.')}</p><div class="actions">${textRoutes}</div>`:
      `<p>${t('A text contact route has not been configured.')}</p><p>${t('If it works for you, a trusted helper can request a call with you. Use the contact preferences to say whose phone it is and when it is safe to talk.')}</p>`)+
    panel(t('Make the page easier to use'),`<p>${t('Choose Gujarati, Hindi or English in the header. Use Text size and Contrast to adjust the page, or your browser zoom for larger text.')}</p><p>${t('Read aloud plays the main instructions. You can also use a keyboard or screen reader to move through the page.')}</p>`)+
    panel(t('Immediate danger'),`<p>${t('For an emergency, contact local emergency services immediately. This desk handles routine village problems.')}</p>`)+
    (mode.demo?panel(t('About this demo'),`<p>${t('Navapura and the sample records are fictional. This is a demonstration, not an official government service.')}</p><p>${t(mode.browserDemo?'Demo entries are saved in this browser and processed by the demo server. Clearing site data resets this workspace.':'Demo entries are saved in this installation’s local database.')}</p><p>${t(mode.messagingMode==='demo'?'No live messages are sent in this demo.':mode.messagingMode==='configured'?'A messaging provider is configured. Staff actions may send real messages.':'Automatic messaging is not configured.')}</p>`):'')+
    audio('help'));
}
async function staff(){const version=routeVersion;const {demo}=await api('mode');if(version!==routeVersion)return;narrow('Staff workspace',form('login',demo?'<p>This local demonstration uses fictional staff accounts. Choose a role to try its workflow.</p>'+select('Demo staff role','role',Object.keys({Operator:1,Official:1,Supervisor:1,Admin:1})):input('Staff name','name')+input('Password','password','password'),'Enter workspace'));bind('login',async d=>{await api('login',d);go('board')})}
function callbackAge(created) {
  const elapsed=Math.max(0,Date.now()-Date.parse(created));
  if(!Number.isFinite(elapsed))return '';
  const hours=Math.floor(elapsed/3600000);
  return new Intl.RelativeTimeFormat(lang()+'-IN',{numeric:'auto'}).format(-(hours>=24?Math.floor(hours/24):hours),hours>=24?'day':'hour');
}
function callbackTimestamp(value) {
  // The retry input is explicitly labelled as India time.
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value||'')?value+':00+05:30':value;
}
function callbackTime(value) { return formatRecordDate(callbackTimestamp(value),{time:true}); }
const rowLink=(row,sub)=>`<a class="row ux4g-card ux4g-card-outline" href="#item/${esc(row.id)}"><div class="line"><strong>${recordText(row.summary||row.hamlet||row.id)}</strong>${statusTag(row.status,t(row.status))}</div><small>${esc(sub)}</small><div class="queue-meta"><span>${t('Requested')} ${esc(callbackAge(row.created))}</span><span>${t('Preferred time')} · ${row.window?recordText(row.window):t('Not specified')}</span>${row.retry?`<span>${t('Retry')} · ${esc(callbackTime(row.retry))}</span>`:''}</div></a>`;
function showBoard(b){
 cats=Object.keys(b.settings.owners);people=b.people;
 const supervisor=['Supervisor','Admin'].includes(b.role),today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}), overdue=r=>r.due&&r.due<today&&!['Closed','Resident confirmed','Work reported complete','Linked duplicate','Out of scope'].includes(r.status);
 const pending=b.calls.filter(c=>!endCalls.includes(c.status)),late=c=>c.retry?Date.parse(callbackTimestamp(c.retry))<Date.now():Date.now()-Date.parse(c.created)>86400000;
 main.innerHTML=`<div class="line board-heading"><div><small>${esc(b.actor)} · ${esc(b.role)}</small><h1>${supervisor?'Operations desk':b.role==='Operator'?'Callback queue':'My work'}</h1></div><div class="actions"><button class="ux4g-btn-outline-neutral ux4g-btn-m" id="refresh-board">Refresh queue</button><button class="ux4g-btn-outline-neutral ux4g-btn-m" id="leave">Sign out</button></div></div>`+(supervisor?`<section class="metrics">${[['Callbacks waiting',pending.length],['Overdue callbacks',pending.filter(late).length],['Awaiting assignment',b.tickets.filter(x=>x.status==='Received').length],['Overdue updates',b.tickets.filter(overdue).length],['External referrals',b.tickets.filter(x=>x.status==='Referred').length],['Disputed',b.tickets.filter(x=>x.status==='Disputed').length]].map(([s,n])=>`<div class="ux4g-card ux4g-card-solid"><b>${n}</b>${s}</div>`).join('')}</section>`:'')+
 (b.role!=='Official'?panel('Callbacks',`<p class="muted">${esc(t('Open a request to see the contact details and record what happened.','संपर्क का विवरण देखने और कॉल का परिणाम दर्ज करने के लिए अनुरोध खोलें।'))}</p>`+btn('Create assisted request','request')+`<div class="grid">${select('Show callbacks','callfilter',['Waiting','New','Scheduled','Overdue','Finished','All'])}${input('Search language, hamlet or reference','query','search',false)}</div><div id="calls"></div>`):'')+panel('Tickets','<div class="queue-filters">'+input('Search tickets','ticketquery','search',false)+select('Show tickets','ticketfilter',['Pending','All','Due today','Overdue',...Object.keys(b.states)])+select('Sort by','ticketsort',['Due date','Newest','Oldest','Owner'])+'</div><div id="tickets"></div>')+(supervisor?panel('Workload and ownership',people.map(n=>`<p>${esc(n)} · ${b.tickets.filter(x=>x.owner===n&&x.status!=='Closed').length} active tickets · ${pending.filter(x=>x.operator===n).length} callbacks</p>`).join('')+btn('Configure ownership and help desk','settings')):'');
 if(b.demo && b.role!=='Official'){
   document.querySelector('#calls').insertAdjacentHTML('afterend',
     '<details class="workspace-disclosure ux4g-accordion__item"><summary class="ux4g-accordion__button">Test incoming message</summary>'+
     form('demo-inbox',select('Channel','channel',['WhatsApp','SMS'])+
     input('Message','body','text',true,'શાળા પાસેની સ્ટ્રીટલાઇટ બંધ છે. કૃપા કરીને ફોન કરો.'),'Add to queue')+'</details>');
   bind('demo-inbox',async data=>{
     const result=await api('demoMessage',data);
     message('Message added to queue.');
     if(result.id)go('item/'+result.id);
   });
 }
 if(b.role==='Operator'){
   const callsPanel=main.querySelector('#calls').closest('section');
   const ticketsPanel=main.querySelector('#tickets').closest('section');
   const switcher=document.createElement('div');
   switcher.className='work-switch ux4g-tab-list ux4g-tab-underline';
   switcher.setAttribute('role','tablist');
   switcher.setAttribute('aria-label',t('Staff workspace','कर्मचारी कार्यस्थल'));
   const queues=[[callsPanel,t('Callbacks','फ़ोन अनुरोध'),pending.length],[ticketsPanel,t('Tickets','टिकट'),b.tickets.length]];
   for(const [index,[panel,label,count]] of queues.entries()){
     const button=document.createElement('button');
     button.className='ux4g-tab-item ux4g-tab-m';
     button.textContent=label+' · '+count;
     button.id='queue-tab-'+index;
     panel.id='queue-panel-'+index;
     panel.setAttribute('role','tabpanel');
     panel.setAttribute('aria-labelledby',button.id);
     button.setAttribute('role','tab');
     button.setAttribute('aria-controls',panel.id);
     button.onclick=()=>{
       sessionStorage.setItem('gramsetu.operatorQueue',String(index));
       for(const [other] of queues)other.hidden=other!==panel;
       for(const control of switcher.children){
         control.setAttribute('aria-selected',String(control===button));
         control.tabIndex=control===button?0:-1;
       }
     };
     switcher.append(button);
   }
   switcher.onkeydown=event=>{
     const tabs=[...switcher.children], current=tabs.indexOf(event.target);
     const next={Home:0, End:tabs.length-1, ArrowRight:(current+1)%tabs.length, ArrowLeft:(current+tabs.length-1)%tabs.length}[event.key];
     if(next===undefined)return;
     event.preventDefault();tabs[next].click();tabs[next].focus();
   };
   callsPanel.before(switcher);
   switcher.children[sessionStorage.getItem('gramsetu.operatorQueue')==='1'?1:0].click();
 }
 document.querySelector('#refresh-board').onclick=async event=>{
  const button=event.currentTarget;
  button.disabled=true;
  try {
    const latest=await api('board');
    if(!button.isConnected)return;
    b=latest;
    board=latest;
    const showingTickets=main.querySelector('#calls')?.closest('section').hidden;
    const filters=[...main.querySelectorAll('.queue-filters select,.queue-filters input,[name=callfilter],[name=query]')].map(el=>[el.name,el.value]);
    showBoard(latest);
    if(showingTickets)main.querySelector('.work-switch button:last-child')?.click();
    for(const [name,value] of filters)main.querySelector('[name='+name+']').value=value;
    main.dispatchEvent(new Event('input'));
    document.querySelector('#refresh-board').focus();
    message('Queue refreshed.');
  } catch(error) {message(error.message)}
  finally {button.disabled=false}
 };
 const list=()=>{if(b.role!=='Official'){const filter=document.querySelector('[name=callfilter]').value,q=document.querySelector('[name=query]').value.toLowerCase();const calls=b.calls.filter(c=>({All:true,New:c.status==='Queued',Scheduled:c.status==='Scheduled',Overdue:pending.includes(c)&&late(c),Waiting:pending.includes(c),Finished:endCalls.includes(c.status)})[filter]&&[c.id,c.language,c.hamlet].join(' ').toLowerCase().includes(q));document.querySelector('#calls').innerHTML=calls.sort((a,b)=>Number(b.status==='Queued')-Number(a.status==='Queued')||a.created.localeCompare(b.created)).map(c=>rowLink(c,[c.id,c.source||'Web',c.language,c.duplicate?'Possible repeat request':''].filter(Boolean).join(' · '))).join('')||'<p>No matching callbacks.</p>'}
 document.querySelector('#tickets').innerHTML=ticketList(b.tickets,overdue,today);};list();main.oninput=list;document.querySelector('#leave').onclick=async()=>{await api('logout');for(const key of Object.keys(sessionStorage))if(key.startsWith('gramsetu.draft.'))sessionStorage.removeItem(key);board=null;go('staff')}
}
async function settings() {
  const version=routeVersion;
  board=await api('board'); if(version!==routeVersion)return; cats=Object.keys(board.settings.owners); people=board.people;
  const settings=board.settings;
  const body=`<h2>${t('Issue ownership')}</h2>`+select('Issue category','category',cats)+
    ['owner','backup','escalation'].map((name,index)=>select(['Default owner','Backup owner','Escalation owner'][index],name,people,settings.owners[cats[0]][index])).join('')+
    `<div class="form-section"><h2>${t('Public contact information')}</h2><p class="form-hint">${t('Publish only verified office details. Leave a field blank when it is not available.')}</p>`+
    input(t('Help desk location (optional)'),'desk','text',false,settings.desk||'')+
    input(t('Opening hours (optional)'),'hours','text',false,settings.hours||'')+
    input('Official phone (optional)','number','tel',false,settings.number||'')+
    input(t('Callback response expectation (optional)'),'responseTime','text',false,settings.responseTime||'')+
    `<p class="form-hint">${t('Use an agreed service expectation, not an unconfirmed promise. Maximum 300 characters.')}</p></div>`;
  narrow(t('Ownership and help desk'),form('config',body,t('Save settings')),'board');
  const f=document.querySelector('#config');
  f.elements.responseTime.maxLength=300;
  f.elements.category.onchange=()=>['owner','backup','escalation'].forEach((name,index)=>{f.elements[name].value=settings.owners[f.elements.category.value][index];});
  bind('config',async data=>{await api('settings',data);go('board');});
  if(board.role==='Admin') {
    document.querySelector('.narrow').insertAdjacentHTML('beforeend',form('category',input('New category','category'),'Add category')+
      (board.demo?'':form('account',input('Staff name','name')+select('Role','role',['Official','Operator','Supervisor','Admin'])+input('Password (12 characters minimum)','password','password'),'Create account')));
    for(const [id,action] of [['category','category'],['account','adduser']]) bind(id,async data=>{await api(action,data);await render();});
  }
}
async function item(id){const version=routeVersion;board=await api('board');if(version!==routeVersion)return;cats=Object.keys(board.settings.owners);people=board.people;const d=await api('detail',{id}),r=d.row,supervisor=['Supervisor','Admin'].includes(board.role);if(version!==routeVersion)return;let body='';
 const isCall=id.startsWith('CB-');
 if(id.startsWith('CB-')){
 body=(r.description?panel(t('Resident’s initial note'),'<p>'+recordText(r.description)+'</p>'):'')+(r.incomingMessage?panel(r.source,'<blockquote>'+recordText(r.incomingMessage)+'</blockquote>'):r.demoStory?panel(t('Practice call','अभ्यास कॉल'),'<p>'+recordText(r.demoStory)+'</p><small>'+t('Use this as the resident’s spoken report.','इसे निवासी का मौखिक विवरण मानें।')+'</small>'):'')+panel('Before calling',`<p>${r.demoStory?esc(r.phone):`<a class="btn primary ux4g-btn-primary ux4g-btn-m" href="tel:+91${esc(r.phone)}">${glyph('☎')}Call resident · ${esc(r.phone)}</a>`} · ${esc(r.language)} · ${esc(r.shared)}</p><p><strong>Safe contact</strong> · ${esc(r.safe)}<br>Preferred time · ${esc(r.window||'Any time')}<br>Hamlet · ${esc(r.hamlet||'Unspecified')}</p>${d.related.map(reference=>relatedLink({...board.tickets.find(ticket=>ticket.id===reference),id:reference},'item')).join('')}`);
 if(!endCalls.includes(r.status)){body+=form('attempt','<div class="call-outcomes"><button type="button" class="ux4g-btn-tonal-primary ux4g-btn-m" data-outcome="Connected">✓ Connected</button><button type="button" class="ux4g-btn-tonal-primary ux4g-btn-m" data-outcome="No answer">○ No answer</button><button type="button" class="ux4g-btn-tonal-primary ux4g-btn-m" data-outcome="Call later">◷ Call later</button></div>'+select('Call outcome','outcome',['Call started','Connected','No answer','Call later','Wrong number','Information only','No actionable issue','Emergency redirected','Needs supervisor','Abuse / harassment','Cancelled','Unreachable','Completed'])+'<div id="retry-choice" hidden>'+input('Retry time in India (for no answer or call later)','retry','datetime-local',false)+'</div><details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">Internal call notes</summary>'+area('Internal call notes','note',false)+'</details>','Record outcome');
 if(r.status==='Connected')body+=form('issue','<h2>Record an issue</h2><p>Check for immediate danger. Ask what happened, when it started, whether it was reported before and what help is needed. Redirect emergencies immediately.</p>'+area('Summary to read back','summary')+input('Exact location or landmark','location')+select('Issue category','category',cats)+check('I read this summary back and the resident confirmed it.')+'<p>Record each separate issue before finishing the call.</p>','Create ticket')}
 }else{
 body=ticketDocument(r);
 if(supervisor)body+=form('assign',select('Accountable owner','owner',people,r.owner),'Assign ticket');
 const states=board.states[r.status].filter(s=>supervisor||!['Closed','Reopened','Linked duplicate','Out of scope'].includes(s)), kinds=['Add note'];if(board.role!=='Operator'){if(states.length)kinds.push('Change status');kinds.push('Transfer')}if(supervisor){kinds.push('Correct category','Amend summary');if(!['Resident confirmed','Closed'].includes(r.status))kinds.push('Exceptional closure')}
 body+='<details class="workspace-disclosure ux4g-accordion__item"><summary class="ux4g-accordion__button">'+glyph('✎')+'Update ticket</summary>'+form('update',select('Action','kind',kinds)+'<div id="fields"></div>'+area('Update or reason','note')+'<details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">Optional details</summary>'+input('Next update by (optional)','due','date',false)+'<label>Photo evidence (optional)<input class="ux4g-input ux4g-input-m" type="file" name="photo" accept="image/*"></label></details>','Save update')+'</details>'
 }
 main.innerHTML=`<div class="staff-record">${back('board')}
   ${isCall?`<div class="ticket-document ux4g-card ux4g-card-outline"><div class="ticket-key">${glyph('☎')}${esc(id)}</div><h1>${recordText(r.hamlet||r.source||t('Callback request'))}</h1>${statusTag(r.status)}</div>`:''}
   <div class="record-layout"><section>${body}</section>
   <aside>${shareTools(r)}${messagePanel(d)}${panel('Audit timeline',timeline(d.history.slice().reverse(),true))}</aside></div>
   <div class="narrow"></div></div>`;
 bindWorkspaceActions(d);
 const attempt=main.querySelector('#attempt');
 if(attempt){
   const outcome=attempt.elements.outcome;
   const retry=attempt.elements.retry;
   const sync=()=>{retry.required=['No answer','Call later'].includes(outcome.value);main.querySelector('#retry-choice').hidden=!retry.required;};
   outcome.addEventListener('change',sync);
   for(const button of attempt.querySelectorAll('[data-outcome]'))button.onclick=()=>{
     outcome.value=button.dataset.outcome;outcome.dispatchEvent(new Event('change',{bubbles:true}));
     if(retry.required)retry.focus();else attempt.querySelector('[type=submit]').focus();
   };
   sync();
 }
 bind('attempt',async (data,formElement)=>{await api('attempt',{...data,id});clearFormDraft(formElement);message('Call outcome saved.');await render()});bind('issue',async (data,formElement)=>{const res=await api('ticket',{...data,id});clearFormDraft(formElement);message('Ticket created · '+res.id);await render()});
 if(board.role!=='Official'){const action=id.startsWith('CB-')?'recover':'assistedFeedback';if((action==='recover'&&!board.demo)||(action==='assistedFeedback'&&r.status==='Work reported complete')){document.querySelector('.narrow').insertAdjacentHTML('beforeend','<details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">Assisted resident service</summary>'+form('assisted',area('How was the resident’s identity verified?','reason')+check('I verified the resident at the help desk.')+(action==='recover'?'':select('Resident response','choice',['Fixed','Partly fixed','Still there','Call me'])),action==='recover'?'Replace access code':'Save resident feedback')+'</details>');bind('assisted',async data=>{const result=await api(action,{...data,verified:true,id});if(result.code){receipt={...result,phone:'',language:''};access=result.code;go('receipt')}else await render()})}}
 const f=document.querySelector('#update');if(f){const fields=document.querySelector('#fields');const change=()=>{const kind=f.kind.value;fields.innerHTML=kind==='Add note'?select('Visibility','visibility',['Internal note','Resident can see this']):kind==='Amend summary'?input('Corrected summary','summary','text',true,r.summary)+input('Exact location or landmark','location','text',true,r.location)+check('The resident confirmed the corrected summary.'):kind==='Exceptional closure'?check('I approve closure with the reason below.'):kind==='Transfer'?select('Receiving owner','owner',people):kind==='Correct category'?select('Correct category','category',cats,r.category)+select('Visibility','visibility',['Internal note','Resident can see this']):select('New status','status',board.states[r.status].filter(s=>supervisor||!['Closed','Reopened','Linked duplicate','Out of scope'].includes(s)))+'<div id="branch"></div>';if(f.status){const branch=()=>document.querySelector('#branch').innerHTML=f.status.value==='Referred'?input('Receiving department','department')+input('External reference (optional)','ref','text',false):f.status.value==='Work reported complete'?input('Work date','completedOn','date',true,new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}))+input('Follow-up needed','followup','text',false):f.status.value==='Linked duplicate'?input('Existing ticket reference','linked'):'';branch();f.status.onchange=branch}};change();f.kind.onchange=change;bind('update',async data=>{const file=f.elements.photo.files[0];delete data.photo;if(file)data.image=await photoData(file);await api('update',{...data,id,version:d.history.length});clearFormDraft(f);message('Ticket updated.');await render()})}
}
function renderServiceBanner(mode) {
  const banner=document.querySelector('#serviceBanner');
  banner.setAttribute('aria-label',t('Service status'));
  banner.hidden=!mode.demo;
  if(!mode.demo) {banner.innerHTML='';return;}
  const text=mode.messagingMode==='configured'
    ? t('Demo staff accounts are enabled. A configured provider may send real messages.')
    : t('Explore with sample details. Navapura and its sample records are fictional.');
  banner.innerHTML=`<span class="demo-badge">${t('Interactive demo')}</span><p>${text} <a href="#help">${t('About this demo')}</a></p>`;
}
async function render(savedView=null) {
  const version=++routeVersion;
  main.oninput=null;
  const [page,id]=(location.hash.slice(1)||'home').split('/');
  document.documentElement.lang=lang();
  nav.setAttribute('aria-label',t('Main navigation'));
  nav.innerHTML=`<a href="#home">${t('Home')}</a><a href="#find">${residentTitle()}</a><a href="#help">${t('Help')}</a><a href="#staff" class="staff-nav">${t('Staff workspace')}</a>
    <label class="language-control"><span>${t('Language')}</span><select class="ux4g-form-select ux4g-form-select-s" id="language" aria-label="${t('Language')}"><option value="gu" lang="gu">ગુજરાતી</option><option value="en" lang="en">English</option><option value="hi" lang="hi">हिन्दी</option></select></label>`;
  const menuToggle=document.querySelector('#menuToggle');
  const displayOptions=document.querySelector('.display-options');
  displayOptions.querySelector('summary').textContent=t('Accessibility');
  const closeMenu=()=>{
    displayOptions.open=false;
    nav.classList.remove('is-open');
    menuToggle.setAttribute('aria-expanded','false');
    menuToggle.setAttribute('aria-label',t('Open navigation'));
    menuToggle.querySelector('span').textContent=({gu:'મેનુ',hi:'मेन्यू',en:'Menu'})[lang()];
  };
  menuToggle.onclick=()=>{
    const open=menuToggle.getAttribute('aria-expanded')!=='true';
    if(!open)displayOptions.open=false;
    menuToggle.setAttribute('aria-expanded',String(open));
    menuToggle.setAttribute('aria-label',t(open?'Close navigation':'Open navigation'));
    menuToggle.querySelector('span').textContent=(open?{gu:'બંધ કરો',hi:'बंद करें',en:'Close'}:{gu:'મેનુ',hi:'मेन्यू',en:'Menu'})[lang()];
    nav.classList.toggle('is-open',open);
  };
  document.onkeydown=event=>{if(event.key==='Escape'&&menuToggle.getAttribute('aria-expanded')==='true'){closeMenu();menuToggle.focus()}};
  nav.onclick=event=>{if(event.target.closest('a'))closeMenu()};
  closeMenu();
  document.querySelector('.skip').textContent=t('Skip to content');
  document.querySelector('.brand span:last-child').innerHTML=esc(t('Gram Setu'))+'<small>'+esc(t('Panchayat help desk'))+'</small>';
  document.querySelector('footer').innerHTML=`<strong>${t('Gram Setu')}</strong><span>${t('Panchayat help desk')}</span><a href="#help">${t('Contact and help')}</a><a href="#staff">${t('Staff workspace')}</a>`;
  renderAccessTools();
  [...nav.querySelectorAll('a')].find(link=>link.hash==='#'+({request:'home',receipt:'home',track:'find',board:'staff',item:'staff',settings:'staff'}[page]||page))?.setAttribute('aria-current','page');
  const language=document.querySelector('#language');
  language.value=lang();
  language.onchange=()=>{
    const saved=captureViewState(main);
    stopAudio();
    localStorage.setItem('gramsetu.language',language.value);
    render(saved);
  };
  main.setAttribute('aria-busy','true');
  language.disabled=true;
  try {
    serviceMode=await api('mode');
    if(version!==routeVersion)return;
    renderServiceBanner(serviceMode);
    switch(page) {
      case 'request': await request();break;
      case 'receipt': await success();break;
      case 'find': await find();break;
      case 'track': await tracking(id);break;
      case 'help': await help();break;
      case 'staff': await staff();break;
      case 'board': board=await api('board');if(version===routeVersion)showBoard(board);break;
      case 'item': await item(id);break;
      case 'settings': await settings();break;
      default: home();
    }
    if(version!==routeVersion)return;
    const restored=restoreViewState(main,savedView);
    translateTree(document.body);
    document.title=(main.querySelector('h1')?.textContent||t('Home'))+' · '+t('Gram Setu');
    if(savedView) {
      language.disabled=false;
      language.focus({preventScroll:true});
      window.scrollTo(0,savedView.scrollY);
      if(restored.missingFiles)message(t('Please choose the photo again after changing language.'));
    } else {
      main.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  } catch(error) {
    if(version!==routeVersion)return;
    narrow(t('Unable to open this page'),`<p role="alert" class="ux4g-alert ux4g-alert-error">${esc(t(error.message))}</p><div class="actions"><button class="btn ux4g-btn-primary ux4g-btn-m primary" id="retry-page">${t('Try again')}</button>${btn(t('Home'),'home')}</div>`);
    document.querySelector('#retry-page').onclick=()=>render(savedView);
    main.focus({preventScroll:true});
  } finally {
    if(version===routeVersion)main.removeAttribute('aria-busy');
    if(language.isConnected)language.disabled=false;
  }
}
function restoreDraft(form,key){
 const saved=JSON.parse(sessionStorage.getItem(key)||'{}');
 for(const [name,value] of Object.entries(saved)){const el=form.elements.namedItem(name);if(el&&el.type!=='file'&&el.type!=='checkbox'){el.value=value;if(el.tagName==='SELECT')el.dispatchEvent(new Event('change'))}}
 form.addEventListener('input',()=>{const values={};for(const el of form.elements){if(el.name&&el.type!=='file'&&el.type!=='checkbox')values[el.name]=el.value}sessionStorage.setItem(key,JSON.stringify(values))})
}
document.addEventListener('invalid', event => {
  if(event.target.setCustomValidity) event.target.setCustomValidity(t('Please complete this field.'));
}, true);
document.addEventListener('input', event => {
  const field=event.target;
  field.setCustomValidity?.('');
  if(field.getAttribute?.('aria-invalid')==='true') {
    field.removeAttribute('aria-invalid');
    field.setAttribute('aria-describedby',field.dataset.previousDescription||'');
    delete field.dataset.previousDescription;
  }
});
let playingAudio = null;
let playingButton = null;
function stopAudio() {
  playingAudio?.pause();
  playingAudio = null;
  if (window.speechSynthesis?.speaking) speechSynthesis.cancel();
  if (playingButton) {
    playingButton.setAttribute('aria-pressed','false');
    playingButton.lastElementChild.textContent = t('Read aloud','पढ़कर सुनाएँ');
    playingButton = null;
  }
}
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-audio]');
  if (!button) return;
  const toggleOff = playingButton === button;
  stopAudio();
  if (toggleOff) return;
  playingButton = button;
  button.setAttribute('aria-pressed','true');
  button.lastElementChild.textContent = t('Stop audio','ऑडियो रोकें');
  const clip = button.dataset.audio;
  if (clip && lang() !== 'en') {
    const player = new Audio('/assets/'+lang()+'-'+clip+'.mp3');
    playingAudio = player;
    player.onended = () => { if (playingAudio === player) stopAudio(); };
    try {
      await player.play();
      return;
    } catch {
      if (playingAudio !== player) return;
      playingAudio = null;
    }
  }
  const speech = window.speechSynthesis;
  const voice = speech?.getVoices().find(item => item.lang.toLowerCase().startsWith(lang()) && item.localService);
  if (!speech || (!voice && lang() !== 'en')) {
    stopAudio();
    return message(t('Audio could not play. The instructions are available on this page.','ऑडियो नहीं चल सका। निर्देश इस पेज पर पढ़ें।'));
  }
  const text = button.dataset.speech || main.querySelector('h1').textContent + '. ' + (main.querySelector('p')?.textContent || '');
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang()+'-IN';
  if (voice) utterance.voice = voice;
  utterance.rate = 0.9;
  utterance.onend = () => { if (playingButton === button) stopAudio(); };
  utterance.onerror = () => { if (playingButton === button) stopAudio(); };
  speech.speak(utterance);
});

function renderAccessTools() {
  const tool=document.querySelector('#accessTools');
  const size=Math.min(150,Math.max(90,Number(localStorage.getItem('gramsetu.textSize'))||100));
  const contrast=localStorage.getItem('gramsetu.contrast')==='on';
  document.documentElement.style.fontSize=size+'%';
  document.documentElement.classList.toggle('high-contrast',contrast);
  tool.innerHTML=`<div class="access-controls" role="group" aria-label="${t('Accessibility')}">
    <span class="access-label">${t('Text size')}</span><div class="access-group">
      <button type="button" class="ux4g-btn-text-neutral ux4g-btn-s" data-size="-10" aria-label="${t('Smaller text')}" ${size<=90?'disabled':''}>A−</button>
      <button type="button" class="ux4g-btn-text-neutral ux4g-btn-s" data-size="0" aria-label="${t('Reset text size')}">${size}%</button>
      <button type="button" class="ux4g-btn-text-neutral ux4g-btn-s" data-size="10" aria-label="${t('Larger text')}" ${size>=150?'disabled':''}>A+</button>
    </div>
    <button class="ux4g-btn-text-neutral ux4g-btn-s" type="button" data-contrast aria-label="${t('High contrast')}" aria-pressed="${contrast}"><span aria-hidden="true">◐</span> ${t('Contrast')}: ${t(contrast?'On':'Off')}</button>
  </div>`;
  tool.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-size')) {
      const step=Number(button.dataset.size);
      localStorage.setItem('gramsetu.textSize',step?Math.min(150,Math.max(90,size+step)):100);
    } else localStorage.setItem('gramsetu.contrast',contrast?'off':'on');
    const selector=button.hasAttribute('data-size')?'[data-size="'+button.dataset.size+'"]':'[data-contrast]';
    renderAccessTools();
    const next=tool.querySelector(selector);
    (next.disabled?tool.querySelector('[data-size="0"]'):next).focus();
  };
}
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView({block:'start'});
});
window.addEventListener('hashchange',()=>{stopAudio();render()});
render();
