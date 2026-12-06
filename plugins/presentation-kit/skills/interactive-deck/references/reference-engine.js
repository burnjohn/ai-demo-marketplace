(function(){
  /* ---- deck config: everything deck-specific lives here ---- */
  const CFG={
    logo:'',                       // e.g. 'img/logo.png'; empty = no logo in the footer
    logoAlt:'',
    openingBlock:'Opening',        // data-block of slides before block 1
    closingBlocks:['Sources','Q&A','Finale'], closingLabel:'Wrap-up',  // grouped together in the contents
    storageKey:'deck-presenter',   // also the prefix for saved settings: <key>-theme, <key>-motion, <key>-reveal
    /* display settings (gear button / keys L, M, A). See "Display settings" in SKILL.md */
    defaults:{ theme:'dark', motion:'flat', reveal:'click' },
    t:{ toStart:'Back to block start', toToc:'Back to contents', toc:'☰ Contents', specBadge:'draft from spec', draft:'draft',
        orchestrator:'orchestrator', skill:'skill', copied:'Copied', copy:'Copy', openSkill:'Open skill', prompt:'Prompt',
        plan:'Plan: ', stepOf:(a,b)=>'Step '+a+' of '+b, end:'End',
        settings:'Settings', theme:'Theme', motion:'Motion', reveal:'Content', saved:'Saved in this browser',
        themeV:{dark:'Dark',light:'Light'}, motionV:{full:'Full',flat:'Flat',off:'Off'}, revealV:{click:'Per click',auto:'Animate in',off:'Static'},
        draftBanner:'<b>File not written yet.</b> Here is what this skill should do:',
        specBanner:'<b>Draft.</b> Written from the specification; it has not had a full run yet.' }
  };
  const stage=document.getElementById('stage'), vp=document.getElementById('viewport');
  const slides=[...stage.querySelectorAll('.slide')];
  const total=slides.length;
  let i=0, step=0, selEl=null;
  /* ---- display settings: theme / motion / content reveal; URL (?theme= &motion= &reveal=) > saved > CFG.defaults ---- */
  const q0=new URLSearchParams(location.search);
  const ls=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } };
  const lsSet=(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} };
  const SET={}; ['theme','motion','reveal'].forEach(k=>SET[k]=q0.get(k)||ls(CFG.storageKey+'-'+k)||CFG.defaults[k]);
  /* a "flow" slide only reveals (data-s) — no highlights, panes, cases or polls. With reveal=auto|off its steps
     collapse: one click = one slide, and the data-s blocks cascade in by themselves (auto) or are just there (off) */
  const isFlow=s=>!!s.querySelector('[data-s]')&&!s.querySelector('[data-hl],[data-pane],[data-go],[data-at]')&&!s.dataset.reveal;
  function applySettings(){
    const b=document.body;
    b.dataset.theme=SET.theme; b.dataset.motion=SET.motion; b.dataset.reveal=SET.reveal;
    slides.forEach(s=>{ const f=SET.reveal!=='click'&&isFlow(s); s.classList.toggle('flow',f);
      if(f){ const order=[...new Set([...s.querySelectorAll('[data-s]')].map(e=>+e.dataset.s))].sort((a,b)=>a-b);
        s.querySelectorAll('[data-s]').forEach(e=>e.style.setProperty('--si',order.indexOf(+e.dataset.s))); } });
  }
  applySettings();
  /* ---- detailed agenda: built from data-toc of every slide ---- */
  {
    const all=[...stage.querySelectorAll('.slide')];
    const gkey=s=>{const b=s.dataset.block||''; return CFG.closingBlocks.includes(b)?CFG.closingLabel:b;};
    const groups=new Map();
    all.forEach((s,k)=>{ if(s.classList.contains('toc')) return; const g=gkey(s); if(!groups.has(g)) groups.set(g,[]); groups.get(g).push({k,title:s.dataset.toc||'',time:(s.dataset.time||'').split('–')[0]}); });
    stage.querySelectorAll('.toc .tc').forEach(col=>{
      col.dataset.g.split('|').forEach(g=>{
        const items=groups.get(g); if(!items) return;
        const h=document.createElement('button'); h.type='button'; h.className='th'; h.dataset.i=items[0].k;
        h.innerHTML='<span></span><small>'+items[0].time+'</small>'; h.firstChild.textContent=g;
        col.appendChild(h);
        items.forEach(it=>{ const b=document.createElement('button'); b.type='button'; b.className='ti'; b.dataset.i=it.k; b.innerHTML='<i>'+String(it.k+1).padStart(2,'0')+'</i><span></span>'; b.lastChild.textContent=it.title; col.appendChild(b); });
      });
      col.querySelectorAll('button').forEach(b=>b.addEventListener('click',e=>{ e.stopPropagation(); e.currentTarget.blur(); go(+b.dataset.i); }));
    });
    stage.querySelectorAll('[data-rub]').forEach(r=>{
      const k=all.findIndex(s=>(s.dataset.block||'').startsWith(r.dataset.rub+' · '));
      const jump=e=>{ e.stopPropagation(); go(k); };
      r.addEventListener('click',jump); r.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); jump(e); } });
    });
  }

  /* block names come from data-block="N · Name" (first slide of each block wins) */
  const RUB={}; slides.forEach(s=>{ const m=/^(\d+) · ([^·]+)/.exec(s.dataset.block||''); if(m&&!RUB[m[1]]) RUB[m[1]]=m[2].trim(); });
  const rubOf=s=>{const m=/^(\d+) · /.exec(s.dataset.block||''); return m?m[1]:(s.dataset.block||'');};
  const rubStart={}; slides.forEach((s,k)=>{ const r=rubOf(s); if(!(r in rubStart)) rubStart[r]=k; });
  const tocAt=slides.findIndex(s=>s.classList.contains('toc'));
  slides.forEach((s,k)=>{
    const f=document.createElement('div'); f.className='foot';
    f.innerHTML='<span class="pg">'+String(k+1).padStart(2,'0')+' / '+total+'</span>'+(CFG.logo?'<img src="'+CFG.logo+'" alt="'+CFG.logoAlt+'">':'');
    s.appendChild(f);
    const r=rubOf(s), c=document.createElement('button'); c.type='button'; c.className='crumb'; c.title=CFG.t.toStart;
    c.innerHTML=(RUB[r]?'<b>'+r+'</b>':'')+'<span></span>'; c.lastChild.textContent=RUB[r]||r;
    c.addEventListener('click',e=>{ e.stopPropagation(); e.currentTarget.blur(); go(rubStart[r]); });
    s.appendChild(c);
    if(tocAt>=0){ const b=document.createElement('button'); b.type='button'; b.className='crumb tocb'; b.title=CFG.t.toToc; b.textContent=CFG.t.toc;
      b.addEventListener('click',e=>{ e.stopPropagation(); e.currentTarget.blur(); go(tocAt); }); s.appendChild(b); }
  });

  /* ---- liquid glass surfaces: tag them and give each a sheen layer ---- */
  const FX='.tile,.rung,.win,.code,.agent,.gate,.ctx,.bubble,.think,.lane,.pat,.quote,.opt,.light,.phr>div,.onb .q,.onb .a,.grp,.pb,.pn,.sk,.chip,.mini span,.howto span,.run,.umsg,.file,.idx,.tag,.chat,.stop .node,.hn,.core,.tree li';
  stage.querySelectorAll(FX).forEach(el=>{
    el.classList.add('fx');
    if(!el.parentElement.closest('.fx')) el.classList.add('top');
    el.appendChild(document.createElement('fx-l'));
  });
  ['band','dots','cglow'].forEach(c=>{ const d=document.createElement('div'); d.className=c; stage.insertBefore(d,slides[0]); });


  /* ---- skill viewer ---- */
  {
    const SK=JSON.parse(document.getElementById('skills-data').textContent);
    const box=document.getElementById('skv'), list=box.querySelector('.skli'), body=box.querySelector('.skbody'), nm=box.querySelector('.skt code'), st=box.querySelector('.sks');
    let cur=null, tab='read', opener=null;
    const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const inl=s=>esc(s).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g,'$1<em>$2</em>');
    function skMd(src){
      const L=src.replace(/\r/g,'').split('\n'); let h='', i=0;
      const cells=r=>r.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
      while(i<L.length){
        const l=L[i];
        if(/^```/.test(l)){ let c=[]; i++; while(i<L.length&&!/^```/.test(L[i])){c.push(L[i]);i++;} i++; h+='<pre><code>'+esc(c.join('\n'))+'</code></pre>'; continue; }
        if(/^\s*$/.test(l)){ i++; continue; }
        let m=/^(#{1,4})\s+(.*)$/.exec(l); if(m){ const n=Math.min(m[1].length,3); h+='<h'+n+'>'+inl(m[2])+'</h'+n+'>'; i++; continue; }
        if(/^---+\s*$/.test(l)){ h+='<hr>'; i++; continue; }
        if(/^\|/.test(l)&&i+1<L.length&&/^\|?\s*:?-{2,}/.test(L[i+1])){ const hd=cells(l); i+=2; let rows=[]; while(i<L.length&&/^\|/.test(L[i])){rows.push(cells(L[i]));i++;} h+='<div class="tw"><table><thead><tr>'+hd.map(c=>'<th>'+inl(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+inl(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'; continue; }
        if(/^>\s?/.test(l)){ let q=[]; while(i<L.length&&/^>\s?/.test(L[i])){q.push(L[i].replace(/^>\s?/,''));i++;} h+='<blockquote>'+inl(q.join(' '))+'</blockquote>'; continue; }
        if(/^\s*([-*]|\d+\.)\s+/.test(l)){
          const ord=/^\s*\d+\./.test(l); let items=[];
          while(i<L.length&&/^\s*([-*]|\d+\.)\s+/.test(L[i])){ const mm=/^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(L[i]); items.push({d:Math.min(2,Math.floor(mm[1].length/2)),t:mm[3]}); i++;
            while(i<L.length&&/^\s{2,}\S/.test(L[i])&&!/^\s*([-*]|\d+\.)\s+/.test(L[i])){ items[items.length-1].t+=' '+L[i].trim(); i++; } }
          let o='', depth=-1; const tag=ord?'ol':'ul';
          items.forEach(it=>{ while(depth<it.d){o+='<'+tag+'>';depth++;} while(depth>it.d){o+='</li></'+tag+'>';depth--;} o+=(o.endsWith('>')&&!o.endsWith('</li>')&&/<(ul|ol)>$/.test(o)?'':'</li>').replace('</li>','</li>')+'<li>'+inl(it.t); });
          while(depth>=0){o+='</li></'+tag+'>';depth--;}
          h+=o.replace(/<(ul|ol)><\/li>/g,'<$1>').replace(/<\/li><\/li>/g,'</li>'); continue; }
        let p=[]; while(i<L.length&&!/^\s*$/.test(L[i])&&!/^(#{1,4}\s|```|\||>|---+\s*$|\s*([-*]|\d+\.)\s+)/.test(L[i])){p.push(L[i]);i++;} if(!p.length){p=[l];i++;} h+='<p>'+inl(p.join(' '))+'</p>';
      }
      return h;
    }
    function skRender(){
      const s=cur; nm.textContent=s.id; st.textContent=s.status==='spec'?CFG.t.specBadge:'';
      list.querySelectorAll('button').forEach(b=>b.classList.toggle('cur',b.dataset.skill===s.id));
      box.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
      box.querySelector('.skcopy').hidden=s.status==='draft';
      if(s.status==='draft'){ body.innerHTML='<div class="plan">'+CFG.t.draftBanner+'</div>'+skMd(s.plan); }
      else if(tab==='raw'){ body.innerHTML='<pre><code></code></pre>'; body.querySelector('code').textContent=s.md; }
      else{
        const m=/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(s.md); let fm=s.status==='spec'?'<div class="plan">'+CFG.t.specBanner+'</div>':'', rest=s.md;
        if(m){ fm+='<div class="fm">'+esc('---\n'+m[1]+'\n---').replace(/^(name|description):/gm,'<b>$1:</b>')+'</div>'; rest=m[2]; }
        body.innerHTML=fm+skMd(rest);
      }
      body.scrollTop=0;
    }
    function skOpen(id,from){ cur=SK.find(x=>x.id===id); if(!cur) return; opener=from||document.activeElement; skList(ctxIds(from)); tab='read'; box.hidden=false; skRender(); box.querySelector('.skclose').focus(); }
    function skClose(){ box.hidden=true; if(opener&&opener.focus) try{opener.focus({preventScroll:true});}catch(e){} document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); }
    function skList(ids){ list.innerHTML=''; SK.filter(s=>!ids||ids.includes(s.id)).forEach(s=>{ const b=document.createElement('button'); b.type='button'; b.dataset.skill=s.id; b.innerHTML='<span></span><small></small>'; b.firstChild.textContent=s.id; b.lastChild.textContent=s.status==='spec'?CFG.t.draft:(s.role?CFG.t.orchestrator:CFG.t.skill); list.appendChild(b); }); }
    const ctxIds=el=>{ const g=el&&el.closest&&(el.closest('.skg')||el.closest('.pipe')); return g?[...new Set([...g.querySelectorAll('[data-skill]')].map(x=>x.dataset.skill))]:null; };
    list.addEventListener('click',e=>{ const b=e.target.closest('button'); if(b){ cur=SK.find(x=>x.id===b.dataset.skill); tab='read'; skRender(); } });
    box.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{ tab=b.dataset.tab; skRender(); }));
    box.querySelector('.skclose').addEventListener('click',skClose);
    box.querySelector('.skb').addEventListener('click',skClose);
    box.querySelector('.skcopy').addEventListener('click',e=>{ const b=e.currentTarget, o=b.textContent; try{ navigator.clipboard.writeText(cur.md).then(()=>{b.textContent=CFG.t.copied; setTimeout(()=>b.textContent=o,1400);},()=>{}); }catch(x){} });
    window.addEventListener('keydown',e=>{ if(box.hidden) return; e.stopPropagation(); if(e.key==='Escape'){ e.preventDefault(); skClose(); } },true);
    SK.forEach(s=>{ if(s.status==='spec') stage.querySelectorAll('.skc[data-skill="'+s.id+'"]').forEach(c=>c.classList.add('spec')); });
    stage.querySelectorAll('.pipe .go code, table code').forEach(c=>{ const id=c.textContent.trim(); if(SK.some(x=>x.id===id)){ c.dataset.skill=id; c.classList.add('sklink'); c.title=CFG.t.openSkill; } });
    stage.addEventListener('click',e=>{ const c=e.target.closest('[data-skill]'); if(!c) return; e.stopPropagation(); e.preventDefault(); skOpen(c.dataset.skill,c); },true);
  }
  const maxS=s=>s.classList.contains('flow')?0:+(s.dataset.steps||0);
  function fit(){
    const r=vp.getBoundingClientRect();
    const sc=Math.min(r.width/1600, r.height/900);
    stage.style.transform='translate('+((r.width-1600*sc)/2)+'px,'+((r.height-900*sc)/2)+'px) scale('+sc+')';
    const rs=document.documentElement.style; rs.setProperty('--lbx',(r.left+(r.width-1600*sc)/2)+'px'); rs.setProperty('--lby',(innerHeight-r.bottom+(r.height-900*sc)/2)+'px');
    rs.setProperty('--lbr',(innerWidth-r.right+(r.width-1600*sc)/2)+'px');
  }
  function title(s){const h=s.querySelector('h1,h2'); return h?h.innerHTML.replace(/<br\s*\/?>/g,' ').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim():'';}

  function render(){
    if(selEl) setSel(null);
    slides.forEach((s,k)=>s.classList.toggle('active',k===i));
    const s=slides[i];
    const bn=/^(\d+)/.exec(s.dataset.block||''); stage.dataset.blk=bn?bn[1]:(s.dataset.block===CFG.openingBlock?'0':'9');
    slides.forEach((o,k)=>{ if(k!==i&&o.classList.contains('flow')) o.querySelectorAll('[data-s]').forEach(e=>e.classList.remove('on')); }); // replay the cascade on every visit
    s.querySelectorAll('[data-s]').forEach(e=>e.classList.toggle('on',s.classList.contains('flow')||+e.dataset.s<=step));
    s.querySelectorAll('[data-hl]').forEach(e=>{
      const n=+e.dataset.hl;
      e.classList.toggle('cur',step>0&&n===step);
      e.classList.toggle('past',step>0&&n<step);
      e.classList.toggle('future',step>0&&n>step);
    });
    s.classList.toggle('revealed',!!s.dataset.reveal&&step>=+s.dataset.reveal);
    s.querySelectorAll('[data-pane]').forEach(e=>e.classList.toggle('show',+e.dataset.pane===step));
    s.querySelectorAll('[data-go]').forEach(e=>{const on=+e.dataset.go===step; e.classList.toggle('cur',on); e.setAttribute('aria-pressed',on);});
    s.querySelectorAll('[data-at]').forEach(e=>e.classList.toggle('hit',e.dataset.at.split(' ').includes(String(step))));
    s.classList.toggle('picked',step>0&&!!s.querySelector('[data-at]'));
    document.getElementById('bar').style.width=((i+1)/total*100)+'%';
    scrubFill.style.width=((i+1)/total*100)+'%'; scrub.setAttribute('aria-valuenow',i+1);
    const h='#s'+(i+1); if(location.hash!==h){ try{history.replaceState(null,'',h);}catch(e){} }
    panel();
  }
  function panel(){
    const s=slides[i];
    document.getElementById('pos').textContent=(i+1)+' / '+total;
    document.getElementById('blk').textContent=s.dataset.block||'';
    document.getElementById('plan').textContent=s.dataset.time?(CFG.t.plan+s.dataset.time):'';
    document.getElementById('stp').textContent=maxS(s)?CFG.t.stepOf(step,maxS(s)):'';
    const t=s.querySelector('template.notes');
    const notes=document.getElementById('notes'), pr=document.getElementById('prompts');
    notes.innerHTML=''; pr.innerHTML='';
    if(t){
      const frag=t.content.cloneNode(true);
      frag.querySelectorAll('pre.prompt').forEach(p=>{
        const box=document.createElement('div'); box.className='pr';
        const head=document.createElement('div'); head.className='ph';
        const lab=document.createElement('span'); lab.textContent=p.dataset.t||CFG.t.prompt;
        const b=document.createElement('button'); b.type='button'; b.className='copy'; b.textContent=CFG.t.copy;
        const pre=document.createElement('pre'); pre.textContent=p.textContent;
        b.addEventListener('click',()=>copyText(pre.textContent,b,pre));
        head.append(lab,b); box.append(head,pre); pr.appendChild(box); p.remove();
      });
      notes.appendChild(frag);
    }
    document.getElementById('prh').hidden=!pr.children.length;
    document.getElementById('next').textContent=i<total-1?title(slides[i+1]):CFG.t.end;
  }
  function copyText(text,btn,el){
    const done=()=>{const o=btn.textContent; btn.textContent=CFG.t.copied; setTimeout(()=>btn.textContent=o,1400);};
    try{ navigator.clipboard.writeText(text).then(done,()=>selectEl(el)); }catch(e){ selectEl(el); }
  }
  function selectEl(el){const r=document.createRange(); r.selectNodeContents(el); const sel=getSelection(); sel.removeAllRanges(); sel.addRange(r);}

  function next(){ if(step<maxS(slides[i])) step++; else if(i<total-1){i++;step=0;} render(); startTimer(); }
  function prev(){ if(step>0) step--; else if(i>0){i--;step=maxS(slides[i]);} render(); }
  function go(n){ i=Math.max(0,Math.min(total-1,n)); step=0; render(); }
  /* ---- scrubber with previews ---- */
  const scrub=document.getElementById('scrub'), scrubFill=scrub.querySelector('.fill'), trk=scrub.querySelector('.trk');
  const peek=document.getElementById('peek'), pv=peek.querySelector('.pv'), capN=peek.querySelector('.cap b'), capT=peek.querySelector('.cap span');
  scrub.setAttribute('aria-valuemin',1); scrub.setAttribute('aria-valuemax',total);
  slides.forEach((s,k)=>{ if(k===0) return; const t=document.createElement('i'); const nb=(s.dataset.block||'')[0], pb=(slides[k-1].dataset.block||'')[0];
    t.className='tk'+(nb!==pb?' blk':''); t.style.left=(k/total*100)+'%'; trk.appendChild(t); });
  document.getElementById('j-next').addEventListener('click',e=>{e.currentTarget.blur(); if(i<total-1){ go(i+1); startTimer(); }});
  document.getElementById('j-prev').addEventListener('click',e=>{e.currentTarget.blur(); if(i>0) go(i-1);});
  const cache=new Map();
  function thumb(k){
    if(cache.has(k)) return cache.get(k);
    const w=document.createElement('div'); w.className='pvs';
    const c=slides[k].cloneNode(true); c.classList.add('active'); c.classList.add('revealed');
    c.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));
    c.querySelectorAll('[data-s]').forEach(e=>e.classList.add('on'));
    c.querySelectorAll('template').forEach(e=>e.remove());
    c.classList.remove('has-sel'); c.querySelectorAll('.sel').forEach(e=>e.classList.remove('sel'));
    w.appendChild(c); cache.set(k,w); return w;
  }
  const idxAt=x=>Math.max(0,Math.min(total-1,Math.floor(x/innerWidth*total)));
  let dragging=false, hoverK=-1;
  function show(x){
    const k=idxAt(x);
    if(k!==hoverK){ hoverK=k; pv.replaceChildren(thumb(k)); capN.textContent=(k+1)+' / '+total; capT.textContent=title(slides[k])||(slides[k].dataset.block||''); }
    peek.style.left=Math.max(8,Math.min(innerWidth-314,x-153))+'px'; peek.classList.add('show');
    return k;
  }
  scrub.addEventListener('pointermove',e=>{ const k=show(e.clientX); if(dragging&&k!==i) go(k); });
  scrub.addEventListener('pointerdown',e=>{ dragging=true; scrub.classList.add('drag'); try{scrub.setPointerCapture(e.pointerId);}catch(_){} go(show(e.clientX)); });
  const end=()=>{ dragging=false; scrub.classList.remove('drag'); };
  scrub.addEventListener('pointerup',end); scrub.addEventListener('pointercancel',end);
  scrub.addEventListener('pointerleave',()=>{ if(!dragging){ peek.classList.remove('show'); hoverK=-1; } });


  let t0=null, tick=null;
  const tEl=document.getElementById('timer');
  function startTimer(){ if(t0) return; t0=Date.now(); tick=setInterval(()=>{const s=Math.floor((Date.now()-t0)/1000); tEl.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');},1000); }
  function resetTimer(){ if(t0){clearInterval(tick); t0=null; tEl.textContent='00:00';} else startTimer(); }
  tEl.addEventListener('click',resetTimer);

  function togglePanel(){ document.body.classList.toggle('presenter'); try{localStorage.setItem(CFG.storageKey,document.body.classList.contains('presenter')?'1':'0');}catch(e){} fit(); }
  function fullscreen(){ try{ if(document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(()=>{}); }catch(e){} }

  document.addEventListener('keydown',e=>{
    const k=e.key;
    if(k==='ArrowRight'||k===' '||k==='PageDown'||k==='ArrowDown'){e.preventDefault();next();}
    else if(k==='ArrowLeft'||k==='PageUp'||k==='ArrowUp'){e.preventDefault();prev();}
    else if(k==='Home'){go(0);} else if(k==='End'){go(total-1);}
    /* letter keys also match the same physical key in a Cyrillic (UK) layout; add your layout's equivalents */
    else if(k.length===1&&'pPзЗ'.includes(k)){togglePanel();}
    else if(k.length===1&&'fFаА'.includes(k)){fullscreen();}
    else if(k.length===1&&'tTеЕ'.includes(k)){resetTimer();}
    else if(k.length===1&&'lLдД'.includes(k)){setOpt('theme',SET.theme==='dark'?'light':'dark');}
    else if(k.length===1&&'mMьЬ'.includes(k)){setOpt('motion',{full:'flat',flat:'off',off:'full'}[SET.motion]);}
    else if(k.length===1&&'aAфФ'.includes(k)){setOpt('reveal',{click:'auto',auto:'off',off:'click'}[SET.reveal]);}
    else if(k==='Escape'&&!setBox.hidden){closeSet();}
    else if(k==='Escape'&&selEl){setSel(null);}
  });
  /* no B key on purpose: many clickers send B (or .) for "black screen" */

  /* ---- settings panel: one gear button in the hint bar, segmented controls inside ---- */
  const OPTS={theme:['dark','light'],motion:['full','flat','off'],reveal:['click','auto','off']};
  const KEYS={theme:'L',motion:'M',reveal:'A'};
  const gear=document.createElement('button'); gear.type='button'; gear.id='b-set'; gear.textContent='⚙'; gear.title=CFG.t.settings;
  gear.setAttribute('aria-expanded','false'); gear.setAttribute('aria-controls','settings');
  document.getElementById('hint').appendChild(gear);
  const setBox=document.createElement('div'); setBox.id='settings'; setBox.hidden=true; setBox.setAttribute('role','dialog'); setBox.setAttribute('aria-label',CFG.t.settings);
  Object.keys(OPTS).forEach(k=>{
    const row=document.createElement('div'); row.className='row';
    row.innerHTML='<span></span><kbd>'+KEYS[k]+'</kbd><div class="seg" role="group"></div>'; row.firstChild.textContent=CFG.t[k];
    OPTS[k].forEach(v=>{ const b=document.createElement('button'); b.type='button'; b.dataset.k=k; b.dataset.v=v; b.textContent=CFG.t[k+'V'][v];
      b.addEventListener('click',()=>setOpt(k,v)); row.lastChild.appendChild(b); });
    setBox.appendChild(row); });
  const note=document.createElement('p'); note.className='hint2'; note.textContent=CFG.t.saved; setBox.appendChild(note);
  document.body.appendChild(setBox);
  const syncSet=()=>setBox.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(SET[b.dataset.k]===b.dataset.v)));
  const openSet=()=>{ setBox.hidden=false; gear.setAttribute('aria-expanded','true'); setBox.querySelector('[aria-pressed="true"]').focus(); };
  function closeSet(){ setBox.hidden=true; gear.setAttribute('aria-expanded','false'); }
  gear.addEventListener('click',e=>{ e.stopPropagation(); setBox.hidden?openSet():closeSet(); });
  setBox.addEventListener('click',e=>e.stopPropagation());
  document.addEventListener('pointerdown',e=>{ if(!setBox.hidden&&!setBox.contains(e.target)&&e.target!==gear) closeSet(); });
  function setOpt(k,v){ SET[k]=v; lsSet(CFG.storageKey+'-'+k,v); applySettings(); syncSet();
    if(k==='motion'&&v!=='full'){ tx=ty=0; kick(); }
    if(k==='reveal') step=Math.min(step,maxS(slides[i]));
    render(); }
  syncSet();

  /* ---- click-to-focus: a card click spotlights it and dims its neighbours; a background click clears ---- */
  function setSel(el){
    if(selEl) selEl.classList.remove('sel');
    selEl=el; if(el) el.classList.add('sel');
    slides.forEach((s,k)=>s.classList.toggle('has-sel',!!el&&k===i));
  }
  /* ---- background parallax + card sheen, pointer-driven; the rAF loop runs only until the eased value settles ---- */
  const fine=matchMedia('(hover:hover) and (pointer:fine)').matches&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
  let mx=0, my=0, tx=0, ty=0, raf=0;
  function loop(){
    mx+=(tx-mx)*.08; my+=(ty-my)*.08;
    stage.style.setProperty('--mx',mx.toFixed(4)); stage.style.setProperty('--my',my.toFixed(4));
    raf=Math.abs(tx-mx)+Math.abs(ty-my)>.001?requestAnimationFrame(loop):0;
  }
  const kick=()=>{ if(!raf) raf=requestAnimationFrame(loop); };
  if(fine){
    stage.addEventListener('pointermove',e=>{
      const r=stage.getBoundingClientRect(), u=(e.clientX-r.left)/r.width, v=(e.clientY-r.top)/r.height;
      if(SET.motion==='off') return;
      if(SET.motion==='full'){ tx=(u-.5)*2; ty=(v-.5)*2; kick(); }   // flat: no parallax/tilt, the slide stays straight
      stage.style.setProperty('--gx',(u*1600).toFixed(1)+'px'); stage.style.setProperty('--gy',(v*900).toFixed(1)+'px');
      stage.classList.add('hov');
      for(let el=e.target.closest('.fx'); el; el=el.parentElement.closest('.fx')){
        const b=el.getBoundingClientRect();
        el.style.setProperty('--px',((e.clientX-b.left)/b.width*100).toFixed(1)+'%'); el.style.setProperty('--py',((e.clientY-b.top)/b.height*100).toFixed(1)+'%');
      }
    });
    stage.addEventListener('pointerleave',()=>{ tx=0; ty=0; kick(); stage.classList.remove('hov'); });
  }

  stage.addEventListener('click',e=>{
    const g=e.target.closest('[data-go]');
    if(g){ step=+g.dataset.go; render(); startTimer(); return; }
    if(e.target.closest('button,a')) return;
    if(getSelection().toString()) return;
    const fx=e.target.closest('.fx');
    if(fx){ setSel(fx===selEl?null:fx); return; }
    if(selEl){ setSel(null); return; }
    /* a click on empty space never changes the slide: only the arrow buttons, the keyboard, a clicker or a swipe do */
  });
  document.getElementById('b-prev').addEventListener('click',prev);
  document.getElementById('b-next').addEventListener('click',next);
  document.getElementById('b-p').addEventListener('click',togglePanel);
  document.getElementById('b-f').addEventListener('click',fullscreen);
  stage.querySelectorAll('[data-copy]').forEach(b=>{const el=document.getElementById(b.dataset.copy); b.addEventListener('click',()=>copyText(el.textContent,b,el));});

  try{ if(localStorage.getItem(CFG.storageKey)==='1') document.body.classList.add('presenter'); }catch(e){}
  const m=/^#s(\d+)$/.exec(location.hash); if(m) i=Math.max(0,Math.min(total-1,(+m[1])-1));
  window.addEventListener('hashchange',()=>{const mm=/^#s(\d+)$/.exec(location.hash); if(mm&&(+mm[1])-1!==i) go((+mm[1])-1);});
  window.addEventListener('resize',fit);
  fit(); render();

  // local QA only: ?shot=N[&step=K] renders one slide; ?audit lists overflowing elements
  const q=new URLSearchParams(location.search);
  if(q.has('shot')||q.has('audit')) document.body.classList.add('qa');
  if(q.has('shot')){ document.body.classList.remove('presenter'); document.getElementById('hint').hidden=true; document.getElementById('bar').hidden=true; scrub.hidden=true; document.querySelectorAll('.jump').forEach(b=>b.hidden=true); i=Math.max(0,Math.min(total-1,(+q.get('shot'))-1)); step=q.has('step')?+q.get('step'):maxS(slides[i]); fit(); render(); }
  if(q.has('audit')){
    const out=[];
    slides.forEach((s,k)=>{
      i=k; step=maxS(s); render();
      const sr=stage.getBoundingClientRect(), sc=sr.width/1600;
      s.querySelectorAll('*').forEach(el=>{
        if(el.closest('.foot,template,svg')||el.classList.contains('art')||el.classList.contains('amb')||el.classList.contains('marker')) return;
        const r=el.getBoundingClientRect(); if(!r.width&&!r.height) return;
        const b=(r.bottom-sr.top)/sc, rt=(r.right-sr.left)/sc, tp=(r.top-sr.top)/sc, lf=(r.left-sr.left)/sc;
        const cut=(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)&&getComputedStyle(el).overflow!=='visible';
        if(b>812||rt>1520||lf<80||tp<52||cut) out.push('s'+(k+1)+' '+el.tagName.toLowerCase()+'.'+[...el.classList].join('.')+' top='+Math.round(tp)+' bottom='+Math.round(b)+' left='+Math.round(lf)+' right='+Math.round(rt)+(cut?' CLIPPED':'')+' "'+(el.textContent||'').trim().slice(0,40)+'"');
      });
    });
    const pre=document.createElement('pre'); pre.id='audit'; pre.textContent=out.length?out.join('\n'):'AUDIT OK'; document.body.appendChild(pre);
  }
})();
