/* ===========================================================
   EUROPA 2027 — motor do diário (scrapbook)
   =========================================================== */
const $=(s,c=document)=>c.querySelector(s);
const $$=(s,c=document)=>[...c.querySelectorAll(s)];
const fmtE=n=>'€ '+Math.round(n).toLocaleString('pt-BR');
const fmtB=n=>'R$ '+Math.round(n).toLocaleString('pt-BR');
// garante cor escura o bastante pra ler no papel kraft
function escurece(hex){
  let h=hex.replace('#',''); if(h.length===3)h=h.split('').map(c=>c+c).join('');
  let r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16);
  const lum=(0.299*r+0.587*g+0.114*b)/255;
  if(lum>0.45){const k=0.42/lum; r=Math.round(r*k);g=Math.round(g*k);b=Math.round(b*k);}
  return '#'+[r,g,b].map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,'0')).join('');
}

const S={ dados:{}, view:'geral', pais:'portugal', cambio:6.5, mapa:null, pins:{}, rota:null };

/* ---------- carregar dados ---------- */
async function carregar(){
  const nomes=['paises','passeios','financeiro','estacoes','permanencia','planos'];
  const res=await Promise.all(nomes.map(n=>fetch('dados/'+n+'.json').then(r=>r.json()).catch(()=>null)));
  nomes.forEach((n,i)=>S.dados[n]=res[i]||{});
  S.cambio=(S.dados.financeiro&&S.dados.financeiro.cambio_eur_brl)||6.5;
  iniciar();
}

function paisPorId(id){return (S.dados.paises.paises||[]).find(p=>p.id===id);}

/* ---------- tema dinâmico por país ---------- */
function aplicarTema(id){
  const p=paisPorId(id); if(!p||!p.tema)return;
  const t=p.tema, r=document.documentElement.style;
  r.setProperty('--acc', escurece(t.primaria||'#8a3324'));   // TEXTO: sempre cor escura e legível
  r.setProperty('--acc-bright', t.accent||'#c98a2e');          // realce (marca-texto)
  r.setProperty('--acc-suave', t.secundaria||t.primaria||'#c6836f');
  document.body.dataset.pais=id;
  S.pais=id;
  $$('.chip-pais').forEach(c=>c.classList.toggle('on',c.dataset.id===id));
  $$('.pais-card').forEach(c=>c.classList.toggle('sel',c.dataset.id===id));
}

/* ---------- troca de visão ---------- */
function setView(v){
  S.view=v; document.body.dataset.view=v;
  $$('.aba').forEach(a=>a.classList.toggle('on',a.dataset.setview===v));
  renderCapa(); renderPasseios(); renderPlano();
}

/* ===========================================================
   CAPA
   =========================================================== */
function renderCapa(){
  const subs={
    geral:'Março a setembro de 2027. Chegar, circular, trabalhar e ver o que a vida oferece — um país de cada vez.',
    richard:'O plano do Richard: renda em euros (remoto ou local), circular pela Europa e cuidar da família no Brasil.',
    kelly:'O plano da Kelly: atendimento, recepção e hotelaria pela Europa — com inglês, e um pé em cada cultura.'
  };
  $('#capa-sub').textContent=subs[S.view]||subs.geral;

  // polaroid da foto (injetada uma vez) — só se houver foto configurada
  if(APP.foto && !$('.capa-foto')){
    const d=document.createElement('div');
    d.className='capa-foto polaroid';
    d.innerHTML=`<span class="tape" style="top:-12px;left:30%;transform:rotate(-6deg)"></span>
      <img src="${APP.foto}" alt="Richard e Kelly" loading="lazy">
      <p class="pol-cap">a gente, antes do embarque ✈</p>`;
    $('.capa-papel').appendChild(d);
  }
}

/* ===========================================================
   MAPA (satélite real + pins + rota)
   =========================================================== */
function iniciarMapa(){
  const m=L.map('leaflet',{zoomControl:true,scrollWheelZoom:false,attributionControl:true}).setView([48,10],4);
  L.tileLayer(APP.tilesSat,{attribution:APP.attrSat,maxZoom:18}).addTo(m);
  L.tileLayer(APP.tilesLabel,{maxZoom:18,opacity:.9}).addTo(m);
  S.mapa=m;

  (S.dados.paises.paises||[]).forEach(p=>{
    const custo=p.custo_mes_eur?p.custo_mes_eur.medio:null;
    const icon=L.divIcon({className:'',html:`<div class="pin-preco">${p.bandeira} ${custo?fmtE(custo)+'/mês':p.nome}</div>`,iconSize:[1,1]});
    const mk=L.marker(p.coord,{icon}).addTo(m);
    mk.on('click',()=>{aplicarTema(p.id); m.flyTo(p.coord,5,{duration:1.1});});
    S.pins[p.id]=mk;
  });

  desenharRota();

  // chips abaixo do mapa
  const chips=$('#mapa-chips');
  chips.innerHTML='';
  (S.dados.paises.paises||[]).forEach(p=>{
    const b=document.createElement('button');
    b.className='chip-pais'; b.dataset.id=p.id; b.textContent=`${p.bandeira} ${p.nome}`;
    b.onclick=()=>{aplicarTema(p.id); m.flyTo(p.coord,5,{duration:1.1}); $('#leaflet').scrollIntoView({behavior:'smooth',block:'center'});};
    chips.appendChild(b);
  });
  aplicarTema(S.pais);
}

function desenharRota(){
  const seq=(S.dados.planos.geral&&S.dados.planos.geral.sequencia_paises_recomendada)||[];
  const pts=seq.map(id=>{const p=paisPorId(id);return p&&p.coord;}).filter(Boolean);
  if(pts.length>1){
    S.rota=L.polyline(pts,{color:'#a6442f',weight:3,dashArray:'2 10',lineCap:'round',opacity:.85}).addTo(S.mapa);
  }
}

/* ===========================================================
   PAÍSES (carimbos)
   =========================================================== */
function renderPaises(){
  const g=$('#paises-grid'); g.innerHTML='';
  (S.dados.paises.paises||[]).forEach(p=>{
    const dif=n=>Array.from({length:5},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('');
    const c=p.custo_mes_eur||{};
    const el=document.createElement('article');
    el.className='pais-card reveal'; el.dataset.id=p.id;
    el.innerHTML=`
      <span class="pais-selo stamp ${p.schengen?'stamp-azul':'stamp-verde'}">${p.schengen?'SCHENGEN':'FORA'}</span>
      <div class="pais-bandeira">${p.bandeira}</div>
      <h3 class="pais-nome">${p.nome}</h3>
      <p class="pais-cap">${p.capital}</p>
      <div class="pais-linha"><span>Custo/mês</span><b>${fmtE(c.medio||0)}</b></div>
      <div class="pais-linha"><span>Entrar</span><span class="dif">${dif(p.facilidade_entrada)}</span></div>
      <div class="pais-linha"><span>Arrumar trampo</span><span class="dif">${dif((p.trabalho&&p.trabalho.facilidade_emprego)||0)}</span></div>
      <p class="pais-cap" style="margin-top:10px;font-size:1.05rem">${p.destaque||''}</p>`;
    el.onclick=()=>{aplicarTema(p.id); if(S.mapa){S.mapa.flyTo(p.coord,5,{duration:1.1});} abrirPais(p);};
    g.appendChild(el);
  });
}

function abrirPais(p){
  // leva pro mapa e mostra trabalho do país num post-it flutuante rápido
  $('#mapa').scrollIntoView({behavior:'smooth',block:'start'});
}

/* ===========================================================
   PASSEIOS (polaroids) + modal 3D
   =========================================================== */
const EMOJI_TIPO={historico:'🏛️','histórico':'🏛️',natureza:'🌿',praia:'🏖️',cidade:'🏙️',cultura:'🎭',gastronomia:'🍷',romantico:'💞','romântico':'💞',medieval:'🏰'};
let paisSel=null;
function renderPasseios(){
  const cont=$('#panfleto'); if(!cont)return;
  let lista=(S.dados.passeios.passeios||[]);
  if(S.view==='richard') lista=lista.filter(p=>p.perfil==='richard'||p.perfil==='ambos');
  if(S.view==='kelly')   lista=lista.filter(p=>p.perfil==='kelly'||p.perfil==='ambos');
  const ordem=(S.dados.paises.paises||[]).map(p=>p.id);
  const grupos={}; lista.forEach(p=>{(grupos[p.pais]=grupos[p.pais]||[]).push(p);});
  let ids=ordem.filter(id=>grupos[id]&&grupos[id].length);
  Object.keys(grupos).forEach(id=>{if(!ids.includes(id))ids.push(id);});
  if(!paisSel||!grupos[paisSel]) paisSel=ids[0];
  const abas=ids.map(id=>{const p=paisPorId(id)||{};
    return `<button class="pf-aba${id===paisSel?' on':''}" data-id="${id}"><span>${p.bandeira||'🏳️'}</span>${p.nome||id}<i>${grupos[id].length}</i></button>`;}).join('');
  cont.innerHTML=`<div class="pf-abas">${abas}</div><div class="pf-folheto" id="pf-folheto"></div>`;
  cont.querySelectorAll('.pf-aba').forEach(b=>b.onclick=()=>{
    paisSel=b.dataset.id; aplicarTema(paisSel);
    cont.querySelectorAll('.pf-aba').forEach(x=>x.classList.toggle('on',x.dataset.id===paisSel));
    renderFolheto(paisSel,grupos[paisSel]);
  });
  renderFolheto(paisSel,grupos[paisSel]);
  observar();
}
function painelPasseioHTML(p,i){
  const texto=p.texto||p.resumo||'';
  const dica=p.dica||'';
  const cur=(p.curiosidades||[]).slice(0,3);
  const custo=p.custo_aprox_eur?fmtE(p.custo_aprox_eur):'grátis';
  const v=(typeof diarioDe==='function'?diarioDe(p.id):null)||{};
  const selo=v.feito?`<div class="pf-selo">✓ fomos</div>`:'';
  const mini=v.foto?`<figure class="pf-polaroid"><img src="${v.foto}" alt="">${v.cap?`<figcaption>${v.cap}</figcaption>`:''}</figure>`:'';
  return `<article class="pf-panel${v.feito?' foi':''}" data-i="${i}">
    ${selo}
    <div class="pf-top"><span>${EMOJI_TIPO[p.tipo]||'📍'} ${p.tipo||''}</span><span class="pf-est">${p.melhor_estacao||''}</span></div>
    <div class="pf-num">Parada ${String(i+1).padStart(2,'0')}</div>
    <h3 class="pf-nome">${p.nome}</h3>
    <div class="pf-local">${p.cidade} · ${custo}</div>
    ${mini}
    <p class="pf-texto">${texto}</p>
    ${cur.length?`<ul class="pf-cur">${cur.map(c=>`<li>${c}</li>`).join('')}</ul>`:''}
    <div class="pf-pe">
      ${dica?`<div class="pf-dica"><b>dica</b> ${dica}</div>`:''}
      <button class="pf-ir" data-i="${i}">voar até o local ✈</button>
    </div>
  </article>`;
}
function renderFolheto(paisId,itens){
  const f=$('#pf-folheto'); if(!f)return;
  const tema=(paisPorId(paisId)||{}).tema||{};
  f.style.setProperty('--faixa',tema.accent||'#c98a2e');
  f.style.setProperty('--faixa-ink',escurece(tema.primaria||'#8a3324'));
  f.innerHTML=itens.map((p,i)=>painelPasseioHTML(p,i)).join('');
  f.querySelectorAll('.pf-ir').forEach(b=>b.onclick=e=>{e.stopPropagation();const p=itens[+b.dataset.i];if(p)abrirPasseio(p);});
  f.querySelectorAll('.pf-panel').forEach(b=>b.onclick=()=>{const p=itens[+b.dataset.i];if(p)abrirPasseio(p);});
}
// PDF: folheto completo (todos os países e passeios)
function folhetoImpressao(ligar){
  const cont=$('#panfleto'); if(!cont)return;
  if(!ligar){ renderPasseios(); return; }
  let lista=(S.dados.passeios.passeios||[]);
  if(S.view==='richard') lista=lista.filter(p=>p.perfil==='richard'||p.perfil==='ambos');
  if(S.view==='kelly')   lista=lista.filter(p=>p.perfil==='kelly'||p.perfil==='ambos');
  const ordem=(S.dados.paises.paises||[]).map(p=>p.id);
  const grupos={}; lista.forEach(p=>{(grupos[p.pais]=grupos[p.pais]||[]).push(p);});
  let ids=ordem.filter(id=>grupos[id]&&grupos[id].length);
  Object.keys(grupos).forEach(id=>{if(!ids.includes(id))ids.push(id);});
  let html='<div class="pf-folheto pf-print" id="pf-folheto">';
  ids.forEach(id=>{const pais=paisPorId(id)||{};
    html+=`<div class="pf-pais-print">${pais.bandeira||''} ${pais.nome||id}</div>`;
    html+=grupos[id].map((p,i)=>painelPasseioHTML(p,i)).join('');
  });
  html+='</div>';
  cont.innerHTML=html;
}

let estacaoAtual='primavera';
function abrirPasseio(p){
  const md=$('#modal'); md.classList.add('on'); md.setAttribute('aria-hidden','false');
  S.passeio=p;
  $('#modal-nome').textContent=p.nome;
  $('#modal-local').textContent=`${p.cidade} · voando até o local real (3D)`;
  $('#modal-curiosidades').innerHTML=(p.curiosidades||[]).map(c=>`<li>${c}</li>`).join('');
  renderDiario(p);
  // estação começa na melhor do passeio
  estacaoAtual=p.melhor_estacao||'primavera';
  $$('.est').forEach(b=>b.classList.toggle('est-on',b.dataset.est===estacaoAtual));
  // MUNDO 3D REAL: satélite + prédios 3D reais + relevo, voo cinematográfico
  const ok=!!(window.Mundo3D&&window.Mundo3D.montar&&window.Mundo3D.montar(p));
  if(ok){ if(window.Mundo3D.estacao)window.Mundo3D.estacao(estacaoAtual); }
  else { $('#modal-mini').innerHTML='<div class="pop3d-stub">carregando o mundo 3D…</div>'; }
}

function setEstacao(e){
  estacaoAtual=e;
  $$('.est').forEach(b=>b.classList.toggle('est-on',b.dataset.est===e));
  if(window.Mundo3D&&window.Mundo3D.estacao)window.Mundo3D.estacao(e);
  const est=(S.dados.estacoes.estacoes||[]).find(x=>x.id===e)||{};
  const dica=S.view==='kelly'?est.dica_kelly:S.view==='richard'?est.dica_richard:est.clima;
  const p=S.passeio;
  if(p)$('#modal-local').textContent=`${p.cidade} · ${e}${dica?' — '+dica:''}`;
}

function fecharModal(){
  const md=$('#modal'); md.classList.remove('on'); md.setAttribute('aria-hidden','true');
  if(window.Mundo3D&&window.Mundo3D.parar)window.Mundo3D.parar();
}

/* ===== Diário "Estivemos aqui" + foto — salvo no próprio aparelho (localStorage) ===== */
const DIARIO_KEY='europa2027_visitas';
function diarioTudo(){ try{return JSON.parse(localStorage.getItem(DIARIO_KEY)||'{}');}catch(_){return{};} }
function diarioGravar(d){ try{localStorage.setItem(DIARIO_KEY,JSON.stringify(d));return true;}catch(e){ alert('Não consegui salvar (memória do navegador cheia). Tente uma foto menor ou remova alguma.'); return false; } }
function diarioDe(id){ return diarioTudo()[id]||null; }
function diarioSet(id,obj){ const d=diarioTudo(); if(obj&&(obj.feito||obj.foto)) d[id]=obj; else delete d[id]; return diarioGravar(d); }
function fotoParaDataURL(file, cb){
  const img=new Image(); const url=URL.createObjectURL(file);
  img.onload=()=>{ const max=900; let w=img.width,h=img.height; if(w>h&&w>max){h=Math.round(h*max/w);w=max;} else if(h>=w&&h>max){w=Math.round(w*max/h);h=max;}
    const c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').drawImage(img,0,0,w,h);
    URL.revokeObjectURL(url); try{cb(c.toDataURL('image/jpeg',0.82));}catch(_){cb(null);} };
  img.onerror=()=>{URL.revokeObjectURL(url);cb(null);};
  img.src=url;
}
function renderDiario(p){
  const box=$('#modal-diario'); if(!box||!p) return;
  const v=diarioDe(p.id)||{}; const feito=!!v.feito;
  box.innerHTML=`<div class="di-linha">
      <button class="di-stamp${feito?' on':''}" id="di-toggle">${feito?'✓ Estivemos aqui':'marcar que fomos'}</button>
      <button class="di-foto" id="di-addfoto">📷 ${v.foto?'trocar foto':'colar foto'}</button>
    </div>
    ${v.foto?`<figure class="di-polaroid"><button class="di-rm" id="di-rm" title="remover foto">✕</button><img src="${v.foto}" alt="nossa foto em ${p.nome}"><input class="di-cap" id="di-cap" maxlength="60" placeholder="escreva algo…" value="${(v.cap||'').replace(/"/g,'&quot;')}"></figure>`:''}`;
  $('#di-toggle').onclick=()=>{ const cur=diarioDe(p.id)||{}; cur.feito=!cur.feito; if(cur.feito)cur.quando=cur.quando||new Date().toISOString().slice(0,10); diarioSet(p.id,cur); renderDiario(p); atualizaBadgePasseios(); };
  $('#di-addfoto').onclick=()=>{ const inp=$('#diario-file'); if(!inp)return; inp.onchange=()=>{ const f=inp.files&&inp.files[0]; inp.value=''; if(!f)return; fotoParaDataURL(f,(du)=>{ if(!du){alert('Não consegui ler essa imagem.');return;} const cur=diarioDe(p.id)||{}; cur.foto=du; cur.feito=true; if(diarioSet(p.id,cur)){renderDiario(p); atualizaBadgePasseios();} }); }; inp.click(); };
  const rm=$('#di-rm'); if(rm) rm.onclick=()=>{ const cur=diarioDe(p.id)||{}; delete cur.foto; delete cur.cap; diarioSet(p.id,cur); renderDiario(p); atualizaBadgePasseios(); };
  const cap=$('#di-cap'); if(cap) cap.onchange=()=>{ const cur=diarioDe(p.id)||{}; cur.cap=cap.value; diarioSet(p.id,cur); };
}
function atualizaBadgePasseios(){ if($('#pf-folheto')&&paisSel){ renderPasseios(); } }


/* ===========================================================
   FINANÇAS (simulador)
   =========================================================== */
function renderFinancas(){
  const f=S.dados.financeiro; if(!f||!f.simulador){return;}
  const sm=f.simulador;
  const box=$('#financas-box');
  box.innerHTML=`
   <div class="sim-grid">
     <div class="sim-controles">
       <div class="sim-item"><label>Renda líquida/mês <b id="v-renda"></b></label>
         <input type="range" id="r-renda" min="${sm.renda.min}" max="${sm.renda.max}" step="${sm.renda.passo}" value="${sm.renda.default}"></div>
       <div class="sim-item"><label>Custo de vida/mês <b id="v-custo"></b></label>
         <input type="range" id="r-custo" min="${sm.custo_pessoal.min}" max="${sm.custo_pessoal.max}" step="${sm.custo_pessoal.passo}" value="${sm.custo_pessoal.default}"></div>
       <div class="sim-item"><label>Ajuda à família/mês <b id="v-rem"></b></label>
         <input type="range" id="r-rem" min="${sm.remessa.min}" max="${sm.remessa.max}" step="${sm.remessa.passo}" value="${sm.remessa.default}"></div>
       <p class="sim-nota">Câmbio usado: 1 € ≈ ${fmtB(S.cambio)} (ilustrativo).</p>
     </div>
     <div class="sim-saldo">
       <p class="handnote" style="margin:0 0 4px">sobra no fim do mês</p>
       <div class="valor" id="v-saldo">—</div>
       <p class="brl" id="v-saldo-brl"></p>
       <p class="sim-nota" id="v-veredito"></p>
     </div>
   </div>`;
  const calc=()=>{
    const renda=+$('#r-renda').value, custo=+$('#r-custo').value, rem=+$('#r-rem').value;
    $('#v-renda').textContent=fmtE(renda); $('#v-custo').textContent=fmtE(custo); $('#v-rem').textContent=fmtE(rem);
    const saldo=renda-custo-rem;
    const el=$('#v-saldo'); el.textContent=(saldo>=0?'+':'−')+fmtE(Math.abs(saldo)).replace('€ ','€ ');
    el.className='valor '+(saldo>=0?'pos':'neg');
    $('#v-saldo-brl').textContent='≈ '+fmtB(Math.abs(saldo)*S.cambio)+(saldo>=0?' sobrando':' faltando');
    const vd=$('#v-veredito');
    vd.textContent = saldo< -200?'aperta demais — precisa de mais renda ou menos remessa.'
      : saldo<200?'empata. dá pra viver, mas sem folga pra guardar.'
      : saldo<900?'respira. dá pra viver e guardar um pouco.'
      : 'folga boa — dá pra viajar mais e criar reserva.';
  };
  ['r-renda','r-custo','r-rem'].forEach(id=>$('#'+id).addEventListener('input',calc));
  calc();
}

/* ===========================================================
   PERMANÊNCIA
   =========================================================== */
function renderPermanencia(){
  const g=$('#permanencia-grid'); const d=S.dados.permanencia; if(!g||!d)return;
  g.innerHTML='';
  (d.estrategias||[]).forEach((e,i)=>{
    const cores=['','rosa','verde','azul'];
    const el=document.createElement('div');
    el.className='postit '+cores[i%4]+' reveal';
    el.style.transform=`rotate(${(i%2?1:-1)*(1+i%3)}deg)`;
    el.innerHTML=`<b style="font-family:var(--fonte-carimbo);font-size:.8rem;text-transform:uppercase;letter-spacing:.05em">${e.titulo}</b>
      <p style="margin:8px 0 0;font-size:1.15rem;line-height:1.1">${e.como||''}</p>
      <p style="margin:8px 0 0;font-family:var(--fonte-maq);font-size:.62rem">⏱ ${e.prazo||''} · p/ ${e.para||'ambos'}</p>`;
    g.appendChild(el);
  });
  observar();
}

/* ===========================================================
   PLANO (por visão)
   =========================================================== */
function renderPlano(){
  const d=S.dados.planos; if(!d)return;
  const p=d[S.view]||d.geral; if(!p)return;
  $('#plano-titulo').textContent=p.titulo||'O plano';
  const box=$('#plano-box');
  let html=`<div class="plano-intro reveal"><p style="font-size:1.08rem;line-height:1.6;margin:0">${p.resumo||''}</p>`;
  const listas=[['trabalho_alvo','Trabalho-alvo'],['passos','Passos'],['pilares','Pilares'],['riscos','Riscos']];
  listas.forEach(([k,lab])=>{ if(p[k]&&p[k].length){ html+=`<p style="margin:16px 0 4px;font-family:var(--fonte-carimbo);text-transform:uppercase;letter-spacing:.06em;color:var(--acc)">${lab}</p><ul style="margin:0;padding-left:18px;line-height:1.5">${p[k].map(x=>`<li>${x}</li>`).join('')}</ul>`; } });
  if(p.observacao) html+=`<p class="handnote" style="margin-top:14px">${p.observacao}</p>`;
  html+=`</div>`;
  // timeline (da visão geral)
  const tl=(d.geral&&d.geral.timeline)||[];
  if(tl.length){
    html+=`<div class="timeline">`+tl.map(m=>`<div class="mes reveal"><h4>${m.mes}</h4><ul>${(m.acoes||[]).map(a=>`<li>${a}</li>`).join('')}</ul></div>`).join('')+`</div>`;
  }
  box.innerHTML=html; observar();
}

/* ===========================================================
   SCROLL REVEAL
   =========================================================== */
let io=null;
function observar(){
  if(!io) io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('vis');io.unobserve(e.target);}}),{threshold:.12});
  $$('.reveal:not(.vis)').forEach(el=>io.observe(el));
}

/* ===========================================================
   INÍCIO
   =========================================================== */
function iniciar(){
  renderCapa(); iniciarMapa(); renderPaises(); renderPasseios(); renderFinancas(); renderPermanencia(); renderPlano();
  observar();

  $$('.aba').forEach(a=>a.onclick=()=>setView(a.dataset.setview));
  $$('.est').forEach(b=>b.onclick=()=>setEstacao(b.dataset.est));
  $('#modal-fechar').onclick=fecharModal;
  $('#modal').onclick=e=>{if(e.target.id==='modal')fecharModal();};
  $('#btn-pdf').onclick=()=>window.print();
  window.addEventListener('beforeprint',()=>{document.documentElement.classList.add('semanim');folhetoImpressao(true);});
  window.addEventListener('afterprint',()=>{document.documentElement.classList.remove('semanim');folhetoImpressao(false);});
  setView((location.search.match(/view=(geral|richard|kelly)/)||[])[1]||'geral');
  if(location.search.includes('noanim'))document.documentElement.classList.add('semanim');
  if(location.hash){const t=document.querySelector(location.hash);if(t)setTimeout(()=>t.scrollIntoView(),600);}
  if(location.search.includes('demo')){const m=(location.search.match(/demo=([a-z_]+)/)||[])[1]; const alvo=(S.dados.passeios.passeios||[]).find(x=>x.landmark3d===(m||'partenon'))||(S.dados.passeios.passeios||[])[0]; if(alvo)setTimeout(()=>abrirPasseio(alvo),700);}
}

document.fonts&&document.fonts.ready.then(()=>{});
carregar();
