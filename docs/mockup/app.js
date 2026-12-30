{
const $=s=>document.querySelector(s), E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const day=n=>{const x=new Date();x.setHours(12,0,0,0);x.setDate(x.getDate()+n);return x};
const D=(n,y)=>day(n).toLocaleDateString('pl-PL',{day:'numeric',month:'short',...(y?{year:'numeric'}:{})});
const dni=n=>n===1?'1 dzień':n+' dni';
const ago=n=>n===0?'dziś':n===1?'wczoraj':D(-n);
const low=s=>s.replace(/^./,c=>c.toLowerCase());
const I=p=>`<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ic={inbox:'<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',cal:'<path d="M8 2v4M16 2v4M3 10h18"/><rect width="18" height="18" x="3" y="4" rx="2"/>',play:'<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8"/>',ext:'<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',back:'<path d="m12 19-7-7 7-7M19 12H5"/>'};
const NAV=[['decyzje','Decyzje',ic.inbox],['terminy','Terminy',ic.cal],['w-toku','W toku',ic.play],['programy','Programy',ic.list],['wnioski','Wnioski',ic.file]];
const ST={ocena:['Do oceny',''],zgoda:['Czeka na zgodę','info'],pytanie:['Pytanie do Claude','info'],toku:['Bierzemy','ok'],obs:['Obserwujemy',''],odp:['Odpuszczone',''],nie:['Nie dla nas',''],cl:['Odrzucone przez Claude','']};
const POW=['Nie nasz temat','Nie spełniamy warunków','Brak partnera','Inny region','Za dużo pracy za tę kwotę'];
const KTO=['Jan','Julia'];
const fresh=()=>({v:2,me:'Jan',ws:'kih',tab:'ocena',sel:null,sub:null,items:JSON.parse(JSON.stringify(DANE)),q:'',ty:'',sf:'akt',mark:[]});
let S=fresh(), undo=null, tmr;
const wide=matchMedia('(min-width:700px)');
const own=()=>S.me==='Jan';
const get=id=>S.items.find(p=>p.id===id);
const mine=()=>S.items.filter(p=>p.w===S.ws);
const cal=p=>p.e==null?null:Math.ceil(p.e*7/5);
const slack=p=>p.d==null?null:p.e==null?p.d:p.d-cal(p);
const byStart=(a,b)=>(slack(a)??999)-(slack(b)??999);
const tone=p=>p.d==null||p.e==null||p.d<0?'':slack(p)<0?'dan':slack(p)<=7?'warn':'';
const view=()=>{const h=location.hash.slice(1);return NAV.some(n=>n[0]===h)?h:'decyzje'};
const queue=()=>mine().filter(p=>p.st===S.tab).sort(byStart);
const left=p=>p.d==null?'ciągły':p.d<0?'minął':dni(p.d);
const start=p=>p.d<0&&p.d!=null?D(p.d):p.e==null?'nakład nieznany':p.d==null?dni(p.e)+' pracy':slack(p)<0?'za mało czasu':slack(p)===0?'zacząć dziś':'zacząć do '+D(slack(p));
const group=p=>{const s=slack(p);return s==null?'Nabór ciągły':s<=7?'Zacząć w ciągu tygodnia':s<=30?'Zacząć w ciągu miesiąca':'Później'};
const link=(i,t,w)=>`<button class="a" data-a="lnk" data-v="${w}">${t}${I(i)}</button>`;

const row=p=>`<button class="row" data-a="open" data-id="${p.id}"${S.sel===p.id&&wide.matches?' aria-current="true"':''}><span><strong>${E(p.n)}</strong><span>${left(p)}</span></span><small><span>${E(p.t)}, ${E(low(p.am))}</span><span class="${tone(p)}">${start(p)}</span></small></button>`;

const decide=p=>{
 const bar=(t,b='')=>`<section class="dec" aria-label="Decyzja"><div class="q" style="flex-wrap:wrap"><b style="font-weight:600">${t}</b>${b}</div></section>`;
 if(p.st==='cl')return bar(`Claude odrzucił wstępnie: ${E(low(p.re))}`,`<button class="b pri" data-a="back">Przywróć do oceny</button><button class="b" data-a="why" data-v="${E(p.re)}">Potwierdź</button>`);
 if(p.st==='toku')return bar(`Bierzemy. Prowadzi ${E(p.os)}, ${E(low(p.et))}`,`${link(ic.ext,'Karta w Plane','kartę w Plane')}${own()?'<button class="b" data-a="back">Zmień decyzję</button>':''}`);
 if(['obs','odp','nie'].includes(p.st))return bar(`${ST[p.st][0]}${p.re?': '+E(low(p.re)):''}`,'<button class="b" data-a="back">Zmień decyzję</button>');
 if(p.st==='pytanie')return bar(`Claude sprawdza: ${E(p.q)}`,'<button class="b" data-a="back">Oceń bez czekania</button>');
 if(p.st==='zgoda'&&!own())return bar('Czeka na zgodę Jana','<button class="b" data-a="back">Wycofaj</button>');
 const yes=p.fit==='tak'||p.st==='zgoda', di=yes?'':' disabled', on=v=>v==='tak'?yes&&!['nie','nw'].includes(S.sub):S.sub===v;
 const sub=S.sub==='nie'?`<div class="sub"><span>Dlaczego?</span>${POW.map(r=>`<button class="b" data-a="why" data-v="${r}">${r}</button>`).join('')}</div>`
 :S.sub==='nw'?`<div class="sub"><label for="ask">Co Claude ma sprawdzić?</label><textarea id="ask" rows="2">${E(p.mi.join('. '))}</textarea><button class="b pri" data-a="ask">Przekaż Claude</button></div>`
 :S.sub==='bi'?`<div class="sub"><label for="os">Kto prowadzi?</label><select id="os">${KTO.map(k=>`<option>${k}</option>`).join('')}</select><button class="b pri" data-a="take">Potwierdź i utwórz kartę w Plane</button></div>`:'';
 return `<section class="dec" aria-label="Decyzja">${p.st==='zgoda'?'<p class="full"><b style="font-weight:600">Julia proponuje wziąć.</b> Decyzja należy do Ciebie.</p>':''}
<div class="q"><span id="q1">Dla nas?</span><div class="grp" role="group" aria-labelledby="q1">${[['tak','Tak'],['nie','Nie'],['nw','Nie wiem']].map(([v,l])=>`<button class="b" data-a="fit" data-v="${v}" aria-pressed="${on(v)}">${l}</button>`).join('')}</div></div>
<div class="q ${yes?'':'off'}"><span id="q2">Warto?</span><div class="grp" role="group" aria-labelledby="q2">${own()?`<button class="b ${yes?'pri':''}" data-a="bi"${di}>Bierzemy</button>`:`<button class="b ${yes?'pri':''}" data-a="prop"${di}>Zaproponuj</button>`}<button class="b" data-a="obs"${di}>Obserwujemy</button><button class="b" data-a="odp"${di}>Odpuszczamy</button></div></div>${sub}</section>`};

const card=p=>{
 const term=p.d==null?'nabór ciągły':p.d<0?`minął ${D(p.d,1)}`:`${D(p.d,1)}, za ${dni(p.d)}`;
 const praca=p.e==null?'nieznana':p.d==null||p.d<0?dni(p.e):`${dni(p.e)}, <span class="${tone(p)}">${slack(p)<0?'za mało czasu dla jednej osoby':start(p)}</span>`;
 const f=[['Termin',term],['Kwota',E(low(p.am))],['Praca',praca],['Wkład własny',E(p.own||'nie podano')],['Kto może',E(p.who||'nie podano')],['Rodzaj pomocy',E(low(p.aid||'nie podano'))],...(p.s?[['Ocena Claude',`dopasowanie ${p.s[0]}, wartość ${p.s[1]}, szansa ${p.s[2]} z 5`],['Sprawdzone',`${E(p.ver)}, ${ago(p.chk)}`]]:[])];
 return `<header class="hd"><h2 tabindex="-1" id="ch">${E(p.n)}</h2><div class="go">${p.url?`<a class="a" href="${E(p.url)}" target="_blank" rel="noopener">Strona naboru${I(ic.ext)}</a>`:p.s?link(ic.ext,'Strona naboru','stronę naboru'):''}${p.doc?link(ic.ext,'Regulamin','regulamin'):''}</div><p class="meta">${E(p.op)}, ${E(low(p.t))}, ${E(p.kr)}</p></header>${decide(p)}
<div class="in"><p class="why">${E(p.why)}</p><dl>${f.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>
<div class="cols"><section class="bl"><h3>Co blokuje</h3><ul>${(p.bl.length?p.bl:['Nic nie znaleziono']).map(x=>`<li>${E(x)}</li>`).join('')}</ul></section><section class="un"><h3>Czego nie wiemy</h3><ul>${(p.mi.length?p.mi:['Wszystko uzupełnione']).map(x=>`<li>${E(x)}</li>`).join('')}</ul></section></div>
<section class="talk"><h3>Opinie i historia</h3>${(p.log||[]).map(l=>`<p><b style="font-weight:600">${E(l[0])}</b> <span class="meta">${ago(l[1])}</span> ${E(l[2])}</p>`).join('')}
<form data-f="op"><input id="opi" aria-label="Twoja opinia" placeholder="Dopisz opinię" maxlength="300" autocomplete="off"><button class="b">Dodaj</button></form></section></div>`};

const V={
decyzje(){const q=queue(),T=[['ocena','Do oceny'],['zgoda',own()?'Twoja zgoda':'Czeka na zgodę'],['pytanie','Pytania']];
 if(wide.matches&&!q.some(p=>p.id===S.sel))S.sel=q[0]?.id??null;
 const p=q.length&&wide.matches?get(S.sel):null; let g='';
 return `<h1 class="vh">Decyzje</h1><div class="two"><div class="col"><div class="tabs" role="group" aria-label="Kolejka">${T.map(([k,l])=>`<button data-a="tab" data-v="${k}" aria-pressed="${S.tab===k}">${l} <b>${mine().filter(x=>x.st===k).length}</b></button>`).join('')}</div>
<div class="list">${q.map(x=>{const h=group(x),o=h===g?'':`<h2 class="gr">${h}</h2>`;g=h;return o+row(x)}).join('')||`<div class="empty"><h3>${S.tab==='ocena'?'Wszystko ocenione':S.tab==='zgoda'?'Nic nie czeka na zgodę':'Brak otwartych pytań'}</h3><p>${S.tab==='ocena'?'Nowe programy pojawią się po przeglądzie Claude.':'Programy trafiają tu z oceny.'}</p></div>`}</div></div><article class="card">${p?card(p):''}</article></div>`},
terminy(){const m=[];for(let i=1;i<=90;i++){const x=day(i);if(x.getDate()===1)m.push([i/90*100,x.toLocaleDateString('pl-PL',{month:'long'})])}
 const L=s=>mine().filter(p=>s.includes(p.st)&&p.d!=null&&p.d>=0&&p.d<=90).sort((a,b)=>a.d-b.d);
 const free=mine().filter(p=>['ocena','zgoda','pytanie','toku'].includes(p.st)&&p.d==null);
 return `<div class="top"><h1 class="keep">Terminy</h1><p class="meta">Pasek to czas na przygotowanie, kreska to termin naboru</p></div>
<div class="pad g"><div class="tl axis"><span></span><span></span><div class="ax">${m.map(([x,l])=>`<span style="left:${x}%">${l}</span>`).join('')}</div></div>
${[['W toku',['toku']],['Czekają na decyzję',['ocena','zgoda','pytanie']]].map(([h,s])=>{const l=L(s);return l.length?`<h3 class="gh">${h}</h3>`+l.map(p=>{const c=p.e==null?0:Math.min(cal(p),p.d);return `<button class="tl" data-a="open" data-id="${p.id}"><strong>${E(p.n)}</strong><span class="meta ${tone(p)}">${start(p)}</span><span class="tk" aria-label="Termin ${D(p.d)}">${m.map(([x])=>`<em style="left:${x}%"></em>`).join('')}${c?`<i class="${tone(p)}" style="left:${(p.d-c)/90*100}%;width:${c/90*100}%"></i>`:''}<b style="left:calc(${p.d/90*100}% - 2px)"></b></span></button>`}).join(''):''}).join('')}
${free.length?`<h3 class="gh">Nabór ciągły</h3><p style="display:flex;flex-wrap:wrap;gap:2px 16px">${free.map(p=>`<button class="a" data-a="open" data-id="${p.id}">${E(p.n)}</button>`).join('')}</p>`:''}</div>`},
'w-toku'(){const l=mine().filter(p=>p.st==='toku').sort((a,b)=>(a.et==='Przygotowanie'?0:1)-(b.et==='Przygotowanie'?0:1)||byStart(a,b));
 return `<div class="top"><h1 class="keep">W toku</h1><p class="meta">Zadania i dokumenty prowadzi zespół w Plane</p></div>${l.length?`<table class="wt"><thead><tr><th>Program</th><th>Prowadzi</th><th>Etap</th><th>Termin</th><th>Następny krok</th><th></th></tr></thead><tbody>${l.map(p=>`<tr><td><button class="n" data-a="open" data-id="${p.id}">${E(p.n)}</button></td><td>${E(p.os)}</td><td><select aria-label="Etap: ${E(p.n)}" data-c="et" data-id="${p.id}">${['Przygotowanie','Złożone','Przyznane','Odrzucone'].map(x=>`<option${x===p.et?' selected':''}>${x}</option>`).join('')}</select></td><td class="nw ${tone(p)}">${p.d==null?'ciągły':p.d<0?'minął '+D(p.d):`${D(p.d)}, za ${dni(p.d)}`}</td><td>${E(p.nx)}</td><td class="nw">${link(ic.ext,'Plane','kartę w Plane')}</td></tr>`).join('')}</tbody></table>`:'<div class="empty"><h3>Jeszcze nic nie bierzemy</h3><p>Program pojawi się tu, gdy Jan wybierze „Bierzemy”.</p></div>'}`},
programy(){const cl=mine().filter(p=>p.st==='cl').length, ty=[...new Set(mine().map(p=>p.t))].sort((a,b)=>a.localeCompare(b,'pl'));
 return `<div class="top"><h1>Programy</h1><input id="fq" type="search" aria-label="Szukaj" placeholder="Szukaj nazwy lub organizatora" value="${E(S.q)}">
<select id="fs" aria-label="Stan" data-c="sf"><option value="akt">Każdy stan</option>${Object.entries(ST).map(([k,v])=>`<option value="${k}"${S.sf===k?' selected':''}>${v[0]}</option>`).join('')}</select>
<select id="ft" aria-label="Rodzaj" data-c="ty"><option value="">Każdy rodzaj</option>${ty.map(t=>`<option${S.ty===t?' selected':''}>${E(t)}</option>`).join('')}</select>
${S.sf==='akt'&&cl?`<button class="a" data-a="showcl">Odrzucone przez Claude: ${cl}</button>`:S.sf!=='akt'?'<button class="a" data-a="showall">Pokaż wszystkie</button>':''}</div>
<div id="tb">${table()}</div>${bulk()}`},
wnioski(){return `<div class="top"><h1 class="keep">Informacje do wniosków</h1><p class="meta">Następny etap, na razie propozycja zakresu</p></div><div class="pad g"><ul class="later">${[['Dane spółki','Dane rejestrowe, wielkość firmy, zatrudnienie, wyniki finansowe.'],['Pomoc de minimis','Kto, kiedy i ile przyznał, ile limitu zostało i kiedy się odnawia.'],['Opisy projektów','Produkt, problem, rynek i zespół w kilku długościach.'],['Dokumenty i oświadczenia','Które mamy, do kiedy są ważne i kto je odnawia.']].map(([a,b])=>`<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ul></div>`}
};
const found=()=>{const q=S.q.trim().toLowerCase();return mine().filter(p=>(S.sf==='akt'?p.st!=='cl':p.st===S.sf)&&(!S.ty||p.t===S.ty)&&(!q||(p.n+' '+p.op).toLowerCase().includes(q))).sort((a,b)=>(a.d??999)-(b.d??999))};
const table=()=>{const l=found();return l.length?`<table class="pk"><thead><tr><th><span class="ck"><input type="checkbox" aria-label="Zaznacz wszystkie" data-c="all"${l.filter(p=>p.st!=='toku').every(p=>S.mark.includes(p.id))?' checked':''}></span></th><th>Program</th><th class="o">Organizator</th><th>Rodzaj i kwota</th><th>Termin</th><th>Stan</th></tr></thead><tbody>${l.map(p=>`<tr><td><label class="ck"><input type="checkbox" aria-label="Zaznacz: ${E(p.n)}" data-c="mk" data-id="${p.id}"${S.mark.includes(p.id)?' checked':''}${p.st==='toku'?' disabled':''}></label></td><td><button class="n" data-a="open" data-id="${p.id}">${E(p.n)}</button></td><td class="o meta">${E(p.op)}</td><td class="meta">${E(p.t)}, ${E(low(p.am||'kwota nieznana'))}</td><td class="nw ${tone(p)}">${p.d==null?'ciągły':p.d<0?'minął '+D(p.d):`${D(p.d)}, za ${dni(p.d)}`}</td><td class="nw"><span class="dot ${ST[p.st][1]}">${ST[p.st][0]}</span></td></tr>`).join('')}</tbody></table>`:'<div class="empty"><h3>Nic nie znaleźliśmy</h3><p>Zmień słowo albo wybierz inny stan.</p></div>'};
const bulk=()=>S.mark.length?`<div class="bulk"><span>Zaznaczone: ${S.mark.length}</span><select id="br" aria-label="Powód">${POW.map(r=>`<option>${r}</option>`).join('')}</select><button class="b" data-a="bnie">Nie dla nas</button><button class="b" data-a="bobs">Obserwujemy</button><button class="a" data-a="bclr">Odznacz</button></div>`:'';

let last='';
const draw=(top)=>{
 const v=view(),ls=$('.list')?.scrollTop||0,cs=$('#v .card')?.scrollTop||0,ds=$('#dlg .card')?.scrollTop||0,ms=$('#v').scrollTop;
 $('#ws').value=S.ws;
 document.querySelectorAll('.mock [data-v]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===S.me));
 const n=mine().filter(p=>p.st==='ocena'||(own()&&p.st==='zgoda')).length;
 $('#nav').innerHTML=NAV.map(([k,l,i])=>`<a href="#${k}"${k===v?' aria-current="page"':''}>${I(i)}${l}${k==='decyzje'&&n?`<b aria-label="${n} do decyzji">${n}</b>`:''}</a>`).join('');
 $('#v').innerHTML=V[v]();
 if($('.list')){$('.list').scrollTop=ls;if(top)$('.row[aria-current]')?.scrollIntoView({block:'nearest'})}
 if($('#v .card')&&!top)$('#v .card').scrollTop=cs;
 if(v===last&&!top)$('#v').scrollTop=ms; last=v;
 const d=$('#dlg');
 if(d.open){const p=get(S.sel);if(p){const t=$('#toast');document.body.append(t);d.innerHTML=`<div class="bk"><button class="a" data-a="close">${I(ic.back)}Wróć</button></div><article class="card">${card(p)}</article>`;d.append(t);if(!top)$('#dlg .card').scrollTop=ds}}
};
const toast=(t,u=undo)=>{clearTimeout(tmr);$('#toast').innerHTML=`<span>${E(t)}</span>${u?'<button data-a="undo">Cofnij</button>':''}`;(($('#dlg').open)?$('#dlg'):document.body).append($('#toast'));tmr=setTimeout(()=>$('#toast').innerHTML='',7000)};
const save=()=>{undo=JSON.stringify({items:S.items,tab:S.tab,sel:S.sel})};
// Zapisuje decyzję, pokazuje komunikat i przechodzi do następnego programu w kolejce.
const done=(p,chg,msg)=>{const q=queue(),i=q.findIndex(x=>x.id===p.id);save();Object.assign(p,chg);(p.log??=[]).push([S.me,0,msg]);S.sub=null;
 if(view()==='decyzje'){const nx=(i>=0?(q[i+1]||q[i-1]):null)?.id??null;S.sel=nx;if($('#dlg').open&&nx==null)$('#dlg').close();draw(1);$($('#dlg').open?'#dlg #ch':'#ch')?.focus({preventScroll:true})}else draw();
 toast(`${p.n}: ${low(msg.replace(/\.$/,''))}`)};
const ctx=s=>($('#dlg').open?$('#dlg'):$('#v')).querySelector(s);
const foc=s=>ctx(s)?.focus({preventScroll:true});
const mass=(c,m)=>{save();const n=S.mark.length;S.mark.forEach(i=>{const p=get(i);Object.assign(p,c);(p.log??=[]).push([S.me,0,m])});S.mark=[];draw();toast(`Zapisano, zaznaczonych: ${n}`)};
const A={
 me(b){S.me=b.dataset.v;S.sub=null;draw()},
 reset(){S=fresh();undo=null;$('#toast').innerHTML='';location.hash='decyzje';draw(1)},
 tab(b){S.tab=b.dataset.v;S.sel=null;S.sub=null;draw(1)},
 open(b){S.sel=+b.dataset.id;S.sub=null;if(view()!=='decyzje'||!wide.matches)$('#dlg').showModal();draw(1);$($('#dlg').open?'#dlg #ch':'#ch')?.focus({preventScroll:true})},
 close(){$('#dlg').close()},
 lnk(b){toast(`W prawdziwej aplikacji otworzy ${b.dataset.v}`,null)},
 fit(b,p){const v=b.dataset.v;p.fit=v;S.sub=v==='tak'?null:v;draw();foc(v==='tak'?'.dec .pri':'.sub button,.sub textarea')},
 why(b,p){done(p,{st:'nie',re:b.dataset.v,fit:'nie'},`Nie dla nas: ${low(b.dataset.v)}.`)},
 ask(b,p){const t=ctx('#ask').value.trim();if(!t){ctx('#ask').focus();return}done(p,{st:'pytanie',q:t,fit:null},`Pytanie do Claude: ${t}`)},
 bi(){S.sub='bi';draw();foc('#os')},
 take(b,p){const o=ctx('#os').value;done(p,{st:'toku',os:o,et:'Przygotowanie',nx:'Rozpisać zadania w Plane',fit:'tak'},`Bierzemy, prowadzi ${o}.`)},
 prop(b,p){done(p,{st:'zgoda',fit:'tak'},'Proponuję wziąć.')},
 obs(b,p){done(p,{st:'obs',re:null},'Obserwujemy.')},
 odp(b,p){done(p,{st:'odp',re:null},'Odpuszczamy.')},
 back(b,p){save();Object.assign(p,{st:'ocena',fit:null,re:null});p.log=[...(p.log||[]),[S.me,0,'Wraca do oceny.']];S.sub=null;draw();toast(`${p.n}: wraca do oceny`)},
 undo(){if(undo){Object.assign(S,JSON.parse(undo));undo=null;S.sub=null;$('#toast').innerHTML='';draw()}},
 add(){$('#add').showModal();$('#an').focus()},
 addx(){$('#add').close()},
 showcl(){S.sf='cl';S.mark=[];draw()},
 showall(){S.sf='akt';S.mark=[];draw()},
 bclr(){S.mark=[];draw()},
 bnie(){const r=$('#br').value;mass({st:'nie',re:r},`Nie dla nas: ${low(r)}.`)},
 bobs(){mass({st:'obs',re:null},'Obserwujemy.')}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled)return;A[b.dataset.a](b,get(S.sel))});
document.addEventListener('change',e=>{const t=e.target,c=t.dataset.c;
 if(t.id==='ws'){S.ws=t.value;S.sel=null;S.sub=null;S.mark=[];S.ty='';draw(1)}
 else if(c==='et'){save();const p=get(+t.dataset.id);p.et=t.value;(p.log??=[]).push([S.me,0,`Etap: ${low(t.value)}.`]);draw();toast(`${p.n}: ${low(t.value)}`)}
 else if(c==='sf'||c==='ty'){S[c]=t.value;S.mark=[];draw();$(t.id==='fs'?'#fs':'#ft').focus()}
 else if(c==='mk'){const i=+t.dataset.id;S.mark=t.checked?[...S.mark,i]:S.mark.filter(x=>x!==i);draw();$(`[data-c=mk][data-id="${i}"]`)?.focus({preventScroll:true})}
 else if(c==='all'){S.mark=t.checked?found().filter(p=>p.st!=='toku').map(p=>p.id):[];draw()}});
document.addEventListener('input',e=>{if(e.target.id==='fq'){S.q=e.target.value;$('#tb').innerHTML=table()}});
document.addEventListener('submit',e=>{e.preventDefault();
 if(e.target.dataset.f==='op'){const i=e.target.querySelector('input'),t=i.value.trim();if(!t){i.focus();return}(get(S.sel).log??=[]).push([S.me,0,t]);draw();foc('#opi')}
 if(e.target.id==='addf'){const u=$('#au').value.trim(),dt=$('#ad').value;let d=null;if(dt){const[y,m,x]=dt.split('-').map(Number);d=Math.round((new Date(y,m-1,x,12)-day(0))/864e5)}
  const p={id:Math.max(...S.items.map(x=>x.id))+1,w:S.ws,n:$('#an').value.trim(),op:'Organizator nieznany',t:'Dodane ręcznie',kr:'kraj nieznany',am:'kwota nieznana',own:'',d,e:null,who:'',aid:'',why:'Program dodany ręcznie. Claude uzupełni opis przy najbliższym przeglądzie.',bl:[],mi:['Kwota i wkład własny','Kto może złożyć','Nakład pracy'],s:null,url:/^https?:\/\//i.test(u)?u:'',st:'ocena',log:[[S.me,0,'Program dodany.']]};
  if(!p.n)return;save();S.items.push(p);S.tab='ocena';S.sel=p.id;e.target.reset();$('#add').close();location.hash='decyzje';draw(1);toast(`${p.n}: dodano do oceny`)}});
$('#dlg').addEventListener('close',()=>{document.body.append($('#toast'));S.sub=null;draw()});
addEventListener('hashchange',()=>{if($('#dlg').open)$('#dlg').close();S.sub=null;draw(1)});
wide.addEventListener('change',()=>draw());
const h=window.claude?.hot;
h?.snapshot?.(()=>S);
const boot=d=>{if(d?.v===2)S={...fresh(),...d};draw(1)};
h?.ready?h.ready(boot):boot(h?.data);
}
