const main=document.querySelector('main'), nav=document.querySelector('nav');
const lang=()=>localStorage.getItem('gramsetu.language')||'gu';
const hi=()=>lang()==='hi';
const t=(en,hindi)=>hi()?hindi:lang()==='gu'?localize(en):en;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(s,to,cls='')=>`<a class="btn ux4g-btn-m ${cls==='primary'?'ux4g-btn-primary':'ux4g-btn-outline-primary'} ${cls}" href="#${esc(to)}">${esc(s)}</a>`;
const input=(label,name,type='text',required=true,value='')=>`<label class="ux4g-input-container"><span class="ux4g-label-m-strong">${esc(label)}</span><span class="ux4g-input ux4g-input-m"><input class="ux4g-input-input" name="${name}" type="${type}" ${type==='tel'?'inputmode="tel" autocomplete="tel"':''} ${required?'required':''} value="${esc(value)}"></span></label>`;
const select=(label,name,opts,chosen='')=>`<label><span class="ux4g-label-m-strong">${esc(label)}</span><select class="ux4g-form-select ux4g-form-select-m" name="${name}">${opts.map(o=>`<option value="${esc(o)}" ${o===chosen?'selected':''}>${esc(hi()?({'Mine':'मेरा','Family member':'परिवार के सदस्य का','Other':'किसी और का','Ask for me first':'पहले मुझसे बात करें','Yes':'हाँ'}[o]||o):o)}</option>`).join('')}</select></label>`;
const area=(label,name,required=true)=>`<label class="ux4g-textarea-container"><span class="ux4g-label-m-strong">${esc(label)}</span><span class="ux4g-textarea ux4g-textarea-m"><textarea class="ux4g-textarea-input" name="${name}" ${required?'required':''} maxlength="3000"></textarea></span></label>`;
const check=label=>`<label class="check ux4g-checkbox ux4g-checkbox-m"><input class="ux4g-checkbox-input" required type="checkbox" name="confirmed"><span class="ux4g-checkbox-control" aria-hidden="true"><span class="ux4g-checkmark"></span></span><span class="ux4g-checkbox-label">${esc(label)}</span></label>`;
const submit=s=>`<button class="btn ux4g-btn-m ux4g-btn-primary primary" type="submit">${esc(s)}</button>`;
const audio=(clip='',text='')=>`<button class="audio btn ux4g-btn-m ux4g-btn-outline-primary" type="button" data-audio="${clip}" data-speech="${esc(text)}" aria-pressed="false"><span aria-hidden="true">♪</span> <span>${t('Listen','सुनें')}</span></button>`;
const back=(to='home')=>`<a class="back ux4g-breadcrumb-link" href="#${to}">← ${t('Back','वापस')}</a>`;
const card=(icon,title,desc,url)=>`<a class="tile ux4g-card ux4g-card-outline" href="#${url}"><span class="icon" aria-hidden="true">${icon}</span><h3>${title}</h3><p>${desc}</p></a>`;
let cats=['Streetlights','Drains','Sanitation','Water points'], people=['Ravi','Meera','Anita','Suman'];
const endCalls=['Completed','Wrong number','Emergency redirected','Cancelled','Information only','No actionable issue','Unreachable'];
let access='',board=null,receipt=null,routeVersion=0;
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
  return navigator.locks.request(key, transact);
}
function panel(title,content){return `<section class="panel ux4g-card ux4g-card-outline"><h2 class="ux4g-card-title">${esc(title)}</h2>${content}</section>`}
function narrow(title,content,to='home'){main.innerHTML=`<div class="narrow">${back(to)}<h1>${esc(title)}</h1>${content}</div>`}
function form(id,body,action){return `<form id="${id}" class="panel ux4g-card ux4g-card-outline">${body}<div class="actions">${submit(action)}</div></form>`}
function bind(id,fn){const f=document.getElementById(id);if(!f)return;const draft=['issue','update','attempt'].includes(id)?'gramsetu.draft.'+board?.actor+location.hash+id:'';if(draft)restoreDraft(f,draft);const nonce=crypto.randomUUID();f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('[type=submit]');f.querySelector('.form-error')?.remove();b.disabled=true;try{await fn({...Object.fromEntries(new FormData(f)),nonce},f);if(draft)sessionStorage.removeItem(draft)}catch(err){const error=document.createElement('p');error.className='ux4g-alert ux4g-alert-error form-error';error.setAttribute('role','alert');error.tabIndex=-1;error.textContent=t(err.message,({'Incorrect or expired OTP.':'OTP गलत है या उसकी समय सीमा समाप्त हो गई है।','Enter a valid 10-digit mobile number.':'मान्य 10 अंकों का मोबाइल नंबर डालें।'})[err.message]||err.message);b.parentElement.before(error);error.focus()}finally{b.disabled=false}}}
function go(route){if(location.hash==='#'+route)render();else location.hash=route}
function home(){
 main.innerHTML=`<div class="hero"><article><span class="place">⌖ &nbsp; ${t('Navapura Gram Panchayat','नवापुरा ग्राम पंचायत')}</span><h1>${t('Need help with a village problem?','गाँव की किसी समस्या में मदद चाहिए?')}</h1><p>${t('Ask for a callback. A member of the Panchayat help team will listen and help you take the next step.','कॉल का अनुरोध करें। पंचायत सहायता टीम आपकी बात सुनेगी और आगे की कार्रवाई में मदद करेगी।')}</p><div class="actions">${btn(t('Ask us to call you','मुझे फ़ोन करें'),'request','primary')}${btn(residentTitle(),'find')}${audio('home')}</div></article><img class="village-photo" src="/assets/village.webp" alt="" width="1050" height="700"></div><section><h2>${t('How it works','यह कैसे काम करता है')}</h2><ol class="steps ux4g-stepper ux4g-stepper-horizontal"><li class="ux4g-stepper-label">${t('Ask for a call','कॉल का अनुरोध करें')}</li><li class="ux4g-stepper-label">${t('Explain the problem','अपनी समस्या बताएँ')}</li><li class="ux4g-stepper-label">${t('Follow the updates','अपडेट देखें')}</li></ol></section><section class="examples"><h2>${t('What can I report?','किस समस्या की जानकारी दे सकते हैं?')}</h2><p>${t('A broken streetlight, an overflowing drain, uncollected rubbish, or a problem at a public water point.','बंद स्ट्रीट लाइट, भरी नाली, न उठाया गया कचरा या सार्वजनिक पानी के नल की समस्या।')}</p></section>`;
}
function request(){
 narrow(t('Ask us to call you','मुझे फ़ोन करें'),form('intake',`<p>${t('You can explain the problem when we call. Use a fictional number in this demo.','कॉल पर अपनी समस्या बताएँ। डेमो में काल्पनिक नंबर डालें।')}</p>`+audio('request')+input(t('Mobile number','मोबाइल नंबर'),'phone','tel')+select(t('Preferred call language','कॉल की भाषा'),'language',['ગુજરાતી','हिन्दी','English'],lang()==='hi'?'हिन्दी':lang()==='en'?'English':'ગુજરાતી')+`<details class="optional ux4g-accordion__item"><summary class="ux4g-accordion__button">${t('Add contact preferences (optional)','संपर्क की पसंद जोड़ें (वैकल्पिक)')}</summary>`+select(t('Whose phone is this?','यह फ़ोन किसका है?'),'shared',['Mine','Family member','Other'])+input(t('Preferred callback time (optional)','पसंदीदा समय (वैकल्पिक)'),'window','text',false)+input(t('Hamlet (optional)','मोहल्ला (वैकल्पिक)'),'hamlet','text',false)+select(t('May we mention the issue to whoever answers?','क्या फ़ोन उठाने वाले से समस्या का ज़िक्र कर सकते हैं?'),'safe',['Ask for me first','Yes'])+select('Update notifications (with permission to discuss the issue)','notify',['None','SMS','WhatsApp'])+'</details>',t('Ask them to call me','कॉल का अनुरोध भेजें')));
 bind('intake',async d=>{receipt=await api('request',d);access=receipt.code;residentPhone=d.phone;pendingOtp=null;
   if(residentToken() && sessionStorage.getItem(residentKey+'.phone')!==d.phone) sessionStorage.removeItem(residentKey);
   go('receipt')})
}
function legacyReceipt(){if(!receipt)return go('find');narrow(t('We received your request','आपका अनुरोध मिल गया है'),panel(receipt.id,`<p>${esc(receipt.phone)} · ${esc(receipt.language)}</p><p>${t('Keep your reference above and this private access code to check updates.','स्थिति देखने के लिए ऊपर दिया संदर्भ और यह निजी कोड सुरक्षित रखें।')}</p><strong class="ref">${esc(receipt.code)}</strong><div class="actions">${btn(t('Check this request','यह अनुरोध देखें'),'track/'+receipt.id,'primary')}${audio('receipt')}</div>`))}
function legacyFind(){narrow(t('Check my request','मेरा अनुरोध देखें'),form('lookup',input(t('Callback or ticket reference','अनुरोध या टिकट नंबर'),'id')+input(t('Private access code','निजी कोड'),'code','password')+btn(t('Need help finding your code?','कोड ढूँढने में मदद चाहिए?'),'help'),t('Show my updates','मेरे अपडेट देखें')));bind('lookup',async d=>{await api('track',d);access=d.code;go('track/'+d.id.trim().toUpperCase())})}
const residentKey = 'gramsetu.residentToken';
let residentPhone = '', pendingOtp = null;
const residentTitle = () => t('My requests and tickets','मेरे अनुरोध और टिकट');
const residentToken = () => sessionStorage.getItem(residentKey) || '';
async function success() {
  if (!receipt) return go('find');
  if (!(await api('mode')).demo) return legacyReceipt();
  narrow(t('We received your request','आपका अनुरोध मिल गया है'), panel(esc(receipt.id),
    '<p>'+esc(receipt.phone)+' · '+esc(receipt.language)+'</p>'+btn(residentTitle(),'find','primary')));
}
async function find() {
  const mode = await api('mode');
  if (!mode.demo) return legacyFind();
  if (residentToken()) {
    try {
      const home = await api('residentHome',{residentToken:residentToken()});
      if (location.hash.startsWith('#find') || location.hash.startsWith('#track')) residentDashboard(home);
      return;
    } catch (err) {
      if (err.message !== 'Please verify your mobile number again.') throw err;
      sessionStorage.removeItem(residentKey);
    }
  }
  if (pendingOtp) return otpForm();
  narrow(residentTitle(),form('resident-phone',
    input(t('Mobile number','मोबाइल नंबर'),'phone','tel',true,residentPhone)+
    '<p>'+t('Use the mobile number on your callback request.','अपने कॉल अनुरोध वाला मोबाइल नंबर डालें।')+'</p>',
    t('Get demo SMS OTP','डेमो SMS OTP प्राप्त करें'))+
    (mode.browserDemo ? '<button class="btn ux4g-btn-m ux4g-btn-outline-primary" id="sample-resident">'+t('Try sample resident','उदाहरण निवासी के रूप में देखें')+' · 6000000000</button>' : ''));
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
  const group=(label,rows,empty)=>panel(label+' ('+rows.length+')',rows.length ? rows.map(r=>
    '<a class="row ux4g-card ux4g-card-outline" href="#track/'+esc(r.id)+'"><div class="line"><strong>'+esc(r.summary||r.hamlet||t('Callback request','कॉल का अनुरोध'))+
    '</strong>'+statusTag(r.status,statusText(r.status))+'</div><small>'+esc(r.id)+(r.callback?' · '+esc(r.callback):'')+
    (r.due?' · '+t('Next update by','अगला अपडेट')+' '+esc(r.due):'')+'</small></a>').join('') : '<p>'+empty+'</p>');
  narrow(residentTitle(),'<div class="line"><span>+91 '+esc(home.phone)+'</span><button class="btn ux4g-btn-outline-neutral ux4g-btn-m" id="resident-out">'+t('Sign out','साइन आउट')+'</button></div>'+
    group(t('Tickets','टिकट'),home.tickets,t('No tickets yet.','अभी कोई टिकट नहीं है।'))+
    group(t('Callback requests','कॉल के अनुरोध'),home.calls,t('No callback requests yet.','अभी कोई कॉल अनुरोध नहीं है।'))+
    btn(t('Request a callback','कॉल का अनुरोध'),'request','primary'));
  document.querySelector('#resident-out').onclick=async()=>{
    const token=residentToken();
    sessionStorage.removeItem(residentKey);sessionStorage.removeItem(residentKey+'.phone');residentPhone='';pendingOtp=null;
    try {await api('residentLogout',{residentToken:token})} finally {go('find')}
  };
}
function timeline(events,staff=false){return `<div class="timeline ux4g-timeline">${events.map(e=>`<article class="ux4g-timeline-step ux4g-timeline-content"><small>${esc(new Date(e.at).toLocaleString(lang()+'-IN',{timeZone:'Asia/Kolkata',hour12:false}))} ${staff?' · '+esc(e.actor)+' · '+(e.public?'Resident-visible':'Internal'):''}</small><strong>${esc(staff?e.state.status:statusText(e.state))}</strong><div>${esc(e.note)}</div>${e.image?'<details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">Photo evidence</summary><img alt="Work photo" style="max-width:100%" src="data:image/jpeg;base64,'+esc(e.image)+'"></details>':''}${staff&&e.state.owner?`<small>Owner · ${esc(e.state.owner)}</small>`:''}</article>`).join('')}</div>`}
async function tracking(id){const demo=(await api('mode')).demo;
 if(demo&&!residentToken()||!demo&&!access)return find();
 const auth=demo?{residentToken:residentToken()}:{code:access};
 let r;try{r=await api('track',{id,...auth})}catch(e){if(demo&&e.message==='Please verify your mobile number again.'){sessionStorage.removeItem(residentKey);return find()}throw e}let extra='';
 if(r.status==='Work reported complete')extra=form('feedback',select(t('Is the problem fixed?','क्या समस्या ठीक हुई?'),'choice',['Fixed','Partly fixed','Still there','Call me'])+area(t('Tell us more (optional)','कुछ और बताएँ (वैकल्पिक)'),'reason',false)+check(t('I confirm this response','मैं इस उत्तर की पुष्टि करता/करती हूँ')),t('Send feedback','प्रतिक्रिया भेजें'));
 narrow(statusText(r.status),panel(r.title,`<span class="ref">${esc(id)}</span><p>${esc(r.location)}</p>${r.due?`<p>${t('Next update by','अगला अपडेट')} <b>${esc(r.due)}</b></p>`:''}${audio({'Work reported complete':'complete',Disputed:'disputed','In progress':'progress'}[r.status]||'track',statusText(r.status))}`)+extra+panel(t('Your updates','आपके अपडेट'),timeline(r.history))+[...r.tickets,...(r.followups||[])].filter(x=>x!==id).map(x=>btn(x,'track/'+x)).join('')+(['Queued','Scheduled'].includes(r.status)?form('cancel',check(t('I want to cancel this callback','मैं यह कॉल रद्द करना चाहता/चाहती हूँ')),t('Cancel callback','कॉल रद्द करें')):'')+btn(t('Get help','मदद लें'),'help'),'find');
 for(const action of ['feedback','cancel'])bind(action,async d=>{await api(action,{...d,id,...auth});await render()})
}
async function help(){const s=await api('help');narrow(t('Panchayat help desk','पंचायत सहायता केंद्र'),panel(t('Get help in person','कार्यालय में मदद लें'),`<p><strong>${esc(s.desk)}</strong><br>${esc(s.hours)}<br>${esc(s.number)}</p><div class="actions">${s.whatsapp?`<a class="btn ux4g-btn-outline-neutral ux4g-btn-m" href="https://wa.me/${esc(s.whatsapp.slice(1))}" target="_blank" rel="noopener">WhatsApp</a>`:''}${s.sms?`<a class="btn ux4g-btn-outline-neutral ux4g-btn-m" href="sms:${esc(s.sms)}">SMS</a>`:''}</div><p>${t('A helper can request a call with you or help you find a reference. Explain who owns the phone and when it is safe to talk.','सहायक कॉल का अनुरोध करने या संदर्भ ढूँढने में मदद कर सकता है। बताएँ कि फ़ोन किसका है और बात करना कब सुरक्षित है।')}</p>${btn(t('Request a callback','कॉल का अनुरोध'),'request','primary')}`)+panel(t('Immediate danger','तत्काल खतरा'),t('For an emergency, contact local emergency services immediately. This desk handles routine village problems.','आपातकाल में तुरंत स्थानीय आपात सेवा से संपर्क करें। यह केंद्र गाँव की सामान्य समस्याओं के लिए है।'))+audio('help'))}
async function staff(){const {demo}=await api('mode');narrow('Staff workspace',form('login',demo?'<p>This local demonstration uses fictional staff accounts. Choose a role to try its workflow.</p>'+select('Demo staff role','role',Object.keys({Operator:1,Official:1,Supervisor:1,Admin:1})):input('Staff name','name')+input('Password','password','password'),'Enter workspace'));bind('login',async d=>{await api('login',d);go('board')})}
const rowLink=(r,sub)=>`<a class="row ux4g-card ux4g-card-outline" href="#item/${esc(r.id)}"><div class="line"><strong>${esc(r.summary||r.hamlet||r.id)}</strong>${statusTag(r.status)}</div><small>${esc(sub)}</small></a>`;
function showBoard(b){
 cats=Object.keys(b.settings.owners);people=b.people;
 const supervisor=['Supervisor','Admin'].includes(b.role),today=new Date().toLocaleDateString('en-CA'), overdue=r=>r.due&&r.due<today&&!['Closed','Resident confirmed','Work reported complete','Linked duplicate','Out of scope'].includes(r.status);
 const pending=b.calls.filter(c=>!endCalls.includes(c.status)),late=c=>c.retry?new Date(c.retry)<new Date():Date.now()-Date.parse(c.created)>86400000;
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
 const list=()=>{if(b.role!=='Official'){const filter=document.querySelector('[name=callfilter]').value,q=document.querySelector('[name=query]').value.toLowerCase();const calls=b.calls.filter(c=>({All:true,New:c.status==='Queued',Scheduled:c.status==='Scheduled',Overdue:pending.includes(c)&&late(c),Waiting:pending.includes(c),Finished:endCalls.includes(c.status)})[filter]&&[c.id,c.language,c.hamlet].join(' ').toLowerCase().includes(q));document.querySelector('#calls').innerHTML=calls.sort((a,b)=>Number(b.status==='Queued')-Number(a.status==='Queued')||a.created.localeCompare(b.created)).map(c=>rowLink(c,[c.id,c.source||'Web',c.language,c.window,c.retry,c.duplicate?'Possible repeat request':''].filter(Boolean).join(' · '))).join('')||'<p>No matching callbacks.</p>'}
 document.querySelector('#tickets').innerHTML=ticketList(b.tickets,overdue,today);};list();main.oninput=list;document.querySelector('#leave').onclick=async()=>{await api('logout');for(const key of Object.keys(sessionStorage))if(key.startsWith('gramsetu.draft.'))sessionStorage.removeItem(key);board=null;go('staff')}
}
async function settings(){board=await api('board');cats=Object.keys(board.settings.owners);people=board.people;const s=board.settings;const body=select('Issue category','category',cats)+['owner','backup','escalation'].map((n,i)=>select(['Default owner','Backup owner','Escalation owner'][i],n,people,s.owners[cats[0]][i])).join('')+input('Help desk location','desk','text',true,s.desk)+input('Opening hours','hours','text',true,s.hours)+input('Official phone (optional)','number','tel',false,s.number);narrow('Ownership and help desk',form('config',body,'Save settings'),'board');const f=document.querySelector('#config');f.category.onchange=()=>['owner','backup','escalation'].forEach((n,i)=>f.elements[n].value=s.owners[f.category.value][i]);bind('config',async d=>{await api('settings',d);go('board')});if(board.role==='Admin'){document.querySelector('.narrow').insertAdjacentHTML('beforeend',form('category',input('New category','category'),'Add category')+(board.demo?'':form('account',input('Staff name','name')+select('Role','role',['Official','Operator','Supervisor','Admin'])+input('Password (12 characters minimum)','password','password'),'Create account')));for(const [id,action] of [['category','category'],['account','adduser']])bind(id,async data=>{await api(action,data);await render()})}}
async function item(id){board=await api('board');cats=Object.keys(board.settings.owners);people=board.people;const d=await api('detail',{id}),r=d.row,supervisor=['Supervisor','Admin'].includes(board.role);let body='';
 const isCall=id.startsWith('CB-');
 if(id.startsWith('CB-')){
 body=(r.incomingMessage?panel(r.source,'<blockquote>'+esc(r.incomingMessage)+'</blockquote>'):r.demoStory?panel(t('Practice call','अभ्यास कॉल'),'<p>'+esc(r.demoStory)+'</p><small>'+t('Use this as the resident’s spoken report.','इसे निवासी का मौखिक विवरण मानें।')+'</small>'):'')+panel('Before calling',`<p>${r.demoStory?esc(r.phone):`<a class="btn primary ux4g-btn-primary ux4g-btn-m" href="tel:+91${esc(r.phone)}">${glyph('☎')}Call resident · ${esc(r.phone)}</a>`} · ${esc(r.language)} · ${esc(r.shared)}</p><p><strong>Safe contact</strong> · ${esc(r.safe)}<br>Preferred time · ${esc(r.window||'Any time')}<br>Hamlet · ${esc(r.hamlet||'Unspecified')}</p>${d.related.map(x=>btn(x,'item/'+x)).join('')}`);
 if(!endCalls.includes(r.status)){body+=form('attempt','<div class="call-outcomes"><button type="button" class="ux4g-btn-tonal-primary ux4g-btn-m" data-outcome="Connected">✓ Connected</button><button type="button" class="ux4g-btn-tonal-primary ux4g-btn-m" data-outcome="No answer">○ No answer</button><button type="button" class="ux4g-btn-tonal-primary ux4g-btn-m" data-outcome="Call later">◷ Call later</button></div>'+select('Call outcome','outcome',['Call started','Connected','No answer','Call later','Wrong number','Information only','No actionable issue','Emergency redirected','Needs supervisor','Abuse / harassment','Cancelled','Unreachable','Completed'])+'<div id="retry-choice" hidden>'+input('Retry time (for no answer or call later)','retry','datetime-local',false)+'</div><details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">Internal call notes</summary>'+area('Internal call notes','note',false)+'</details>','Record outcome');
 if(r.status==='Connected')body+=form('issue','<h2>Record an issue</h2><p>Check for immediate danger. Ask what happened, when it started, whether it was reported before and what help is needed. Redirect emergencies immediately.</p>'+area('Summary to read back','summary')+input('Exact location or landmark','location')+select('Issue category','category',cats)+check('I read this summary back and the resident confirmed it.')+'<p>Record each separate issue before finishing the call.</p>','Create ticket')}
 }else{
 body=ticketDocument(r);
 if(supervisor)body+=form('assign',select('Accountable owner','owner',people,r.owner),'Assign ticket');
 const states=board.states[r.status].filter(s=>supervisor||!['Closed','Reopened','Linked duplicate','Out of scope'].includes(s)), kinds=['Add note'];if(board.role!=='Operator'){if(states.length)kinds.push('Change status');kinds.push('Transfer')}if(supervisor){kinds.push('Correct category','Amend summary');if(!['Resident confirmed','Closed'].includes(r.status))kinds.push('Exceptional closure')}
 body+='<details class="workspace-disclosure ux4g-accordion__item"><summary class="ux4g-accordion__button">'+glyph('✎')+'Update ticket</summary>'+form('update',select('Action','kind',kinds)+'<div id="fields"></div>'+area('Update or reason','note')+'<details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">Optional details</summary>'+input('Next update by (optional)','due','date',false)+'<label>Photo evidence (optional)<input class="ux4g-input ux4g-input-m" type="file" name="photo" accept="image/*"></label></details>','Save update')+'</details>'
 }
 main.innerHTML=`<div class="staff-record">${back('board')}
   ${isCall?`<div class="ticket-document ux4g-card ux4g-card-outline"><div class="ticket-key">${glyph('☎')}${esc(id)}</div><h1>${esc(r.hamlet||r.source||'Callback request')}</h1>${statusTag(r.status)}</div>`:''}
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
 bind('attempt',async data=>{await api('attempt',{...data,id});message('Call outcome saved.');await render()});bind('issue',async data=>{const res=await api('ticket',{...data,id});message('Ticket created · '+res.id);await render()});
 if(board.role!=='Official'){const action=id.startsWith('CB-')?'recover':'assistedFeedback';if((action==='recover'&&!board.demo)||(action==='assistedFeedback'&&r.status==='Work reported complete')){document.querySelector('.narrow').insertAdjacentHTML('beforeend','<details class="ux4g-accordion__item"><summary class="ux4g-accordion__button">Assisted resident service</summary>'+form('assisted',area('How was the resident’s identity verified?','reason')+check('I verified the resident at the help desk.')+(action==='recover'?'':select('Resident response','choice',['Fixed','Partly fixed','Still there','Call me'])),action==='recover'?'Replace access code':'Save resident feedback')+'</details>');bind('assisted',async data=>{const result=await api(action,{...data,verified:true,id});if(result.code){receipt={...result,phone:'',language:''};access=result.code;go('receipt')}else await render()})}}
 const f=document.querySelector('#update');if(f){const fields=document.querySelector('#fields');const change=()=>{const kind=f.kind.value;fields.innerHTML=kind==='Add note'?select('Visibility','visibility',['Internal note','Resident can see this']):kind==='Amend summary'?input('Corrected summary','summary','text',true,r.summary)+input('Exact location or landmark','location','text',true,r.location)+check('The resident confirmed the corrected summary.'):kind==='Exceptional closure'?check('I approve closure with the reason below.'):kind==='Transfer'?select('Receiving owner','owner',people):kind==='Correct category'?select('Correct category','category',cats,r.category)+select('Visibility','visibility',['Internal note','Resident can see this']):select('New status','status',board.states[r.status].filter(s=>supervisor||!['Closed','Reopened','Linked duplicate','Out of scope'].includes(s)))+'<div id="branch"></div>';if(f.status){const branch=()=>document.querySelector('#branch').innerHTML=f.status.value==='Referred'?input('Receiving department','department')+input('External reference (optional)','ref','text',false):f.status.value==='Work reported complete'?input('Work date','completedOn','date',true,new Date().toLocaleDateString('en-CA'))+input('Follow-up needed','followup','text',false):f.status.value==='Linked duplicate'?input('Existing ticket reference','linked'):'';branch();f.status.onchange=branch}};change();f.kind.onchange=change;bind('update',async data=>{const file=f.elements.photo.files[0];delete data.photo;if(file)data.image=await photoData(file);await api('update',{...data,id,version:d.history.length});message('Ticket updated.');await render()})}
}
async function render(){const v=++routeVersion;main.oninput=null;const [page,id]=(location.hash.slice(1)||'home').split('/');document.documentElement.lang=lang();nav.innerHTML=`<a href="#home">${t('Home','होम')}</a><a href="#find">${residentTitle()}</a><a href="#help">${t('Help','मदद')}</a><a href="#staff" class="staff-nav">${t('Staff workspace','कर्मचारी कार्यस्थल')}</a><select class="ux4g-form-select ux4g-form-select-s" id="language" aria-label="ભાષા / Language" style="width:auto"><option value="gu">ગુજરાતી</option><option value="en">English</option><option value="hi">हिन्दी</option></select>`;document.querySelector('.skip').textContent=t('Skip to content','मुख्य भाग पर जाएँ');document.querySelector('.brand span:last-child').innerHTML=esc(t('Gram Setu','ग्राम सेतु'))+'<small>'+esc(t('Panchayat help desk','पंचायत सहायता केंद्र'))+'</small>';document.querySelector('footer').innerHTML='<strong>'+esc(t('Gram Setu','ग्राम सेतु'))+'</strong><span>'+esc(t('Navapura · Local demonstration','नवापुरा · स्थानीय डेमो'))+'</span><a href="#staff">'+esc(t('Staff workspace','कर्मचारी कार्यस्थल'))+'</a><a href="#help">'+esc(t('Contact and help','संपर्क और सहायता'))+'</a><a href="https://www.india.gov.in/" target="_blank" rel="noopener">'+esc(t('National Portal of India','भारत का राष्ट्रीय पोर्टल'))+'</a><small>'+esc(t('Reviewed','समीक्षा'))+' <time datetime="2026-12-08">'+new Intl.DateTimeFormat(lang()+'-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date('2026-12-08T00:00:00+05:30'))+'</time></small>';renderAccessTools();[...nav.querySelectorAll('a')].find(a=>a.hash==='#'+(({request:'home',receipt:'home',track:'find',board:'staff',item:'staff',settings:'staff'})[page]||page))?.setAttribute('aria-current','page');const language=document.querySelector('#language');language.value=lang();language.onchange=()=>{stopAudio();localStorage.setItem('gramsetu.language',language.value);render()};try{switch(page){case'request':request();break;case'receipt':await success();break;case'find':await find();break;case'track':await tracking(id);break;case'help':await help();break;case'staff':await staff();break;case'board':board=await api('board');if(v===routeVersion)showBoard(board);break;case'item':await item(id);break;case'settings':await settings();break;default:home()}if(v===routeVersion){translateTree(document.body);document.title=(main.querySelector('h1')?.textContent||'Home')+' · '+t('Gram Setu','ग्राम सेतु');main.focus({preventScroll:true});window.scrollTo(0,0)}}catch(e){narrow(t('Unable to open this page','पृष्ठ नहीं खुल सका'),`<p role="alert" class="ux4g-alert ux4g-alert-error">${esc(e.message)}</p>`+btn(t('Find my request','अनुरोध देखें'),'find')+btn('Staff access','staff'))}}
function restoreDraft(form,key){
 const saved=JSON.parse(sessionStorage.getItem(key)||'{}');
 for(const [name,value] of Object.entries(saved)){const el=form.elements.namedItem(name);if(el&&el.type!=='file'&&el.type!=='checkbox'){el.value=value;if(el.tagName==='SELECT')el.dispatchEvent(new Event('change'))}}
 form.addEventListener('input',()=>{const values={};for(const el of form.elements){if(el.name&&el.type!=='file'&&el.type!=='checkbox')values[el.name]=el.value}sessionStorage.setItem(key,JSON.stringify(values))})
}
document.addEventListener('invalid',e=>{if(lang()==='gu'&&e.target.setCustomValidity)e.target.setCustomValidity('કૃપા કરીને આ વિગત યોગ્ય રીતે ભરો.')},true);
document.addEventListener('input',e=>e.target.setCustomValidity?.(''));
let playingAudio = null;
let playingButton = null;
function stopAudio() {
  playingAudio?.pause();
  playingAudio = null;
  if (window.speechSynthesis?.speaking) speechSynthesis.cancel();
  if (playingButton) {
    playingButton.setAttribute('aria-pressed','false');
    playingButton.lastElementChild.textContent = t('Listen','सुनें');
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
  const tool = document.querySelector('#accessTools');
  const size = Number(localStorage.getItem('gramsetu.textSize')) || 100;
  const contrast = localStorage.getItem('gramsetu.contrast') === 'on';
  document.documentElement.style.fontSize = size+'%';
  document.documentElement.classList.toggle('high-contrast', contrast);
  tool.innerHTML = `<div class="access-controls" role="group" aria-label="${t('Accessibility','सुलभता')}">
    <button type="button" class="ux4g-btn-text-neutral ux4g-btn-s" data-size="-10" aria-label="${t('Smaller text','छोटा पाठ')}" ${size<=90?'disabled':''}>A−</button>
    <button type="button" class="ux4g-btn-text-neutral ux4g-btn-s" data-size="0" aria-label="${t('Reset text size','मूल पाठ आकार')}">A</button>
    <button type="button" class="ux4g-btn-text-neutral ux4g-btn-s" data-size="10" aria-label="${t('Larger text','बड़ा पाठ')}" ${size>=130?'disabled':''}>A+</button>
    <button class="ux4g-btn-text-neutral ux4g-btn-s" type="button" data-contrast aria-label="${t('High contrast','उच्च कंट्रास्ट')}" aria-pressed="${contrast}">◐</button>
  </div>`;
  tool.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-size')) {
      const step = Number(button.dataset.size);
      localStorage.setItem('gramsetu.textSize',step ? Math.min(130,Math.max(90,size+step)) : 100);
    } else localStorage.setItem('gramsetu.contrast',contrast?'off':'on');
    const selector = button.hasAttribute('data-size') ? '[data-size="'+button.dataset.size+'"]' : '[data-contrast]';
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
