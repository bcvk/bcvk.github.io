/* Çipik: a local sticker preview, shared by mouse, touch and keyboard. */
(() => {
  const $ = s => document.querySelector(s);
  const { T } = JSON.parse($('#bp-data').textContent);
  const sheet = $('[data-project-sheet]'), toggle = $('[data-printer-toggle]');
  const lab = $('#sticker-lab'), choices = $('.motifs'), input = $('.print-settings input');
  const run = $('[data-run]'), download = $('[data-download]');
  const ticket = $('.ticket'), c = ticket.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const art = {
    star: ['M32 5Q34 4 35 7L43 22 60 24Q63 25 60 29L48 41 51 57Q51 61 47 59L32 51 17 59Q13 61 13 57L16 41 4 29Q1 25 5 24L21 22 29 7Q30 5 32 5Z','M24 32v3m16-3v3M28 39q4 5 8 0'],
    cat: ['M9 27 8 7Q8 4 11 6L25 16Q32 14 39 16L53 6Q56 4 56 7L55 27C68 62 -4 62 9 27Z','M22 30v3m20-3v3M26 39q3 5 6 0 3 5 6 0M30 36h4l-2 3zM13 35 3 32m10 8L3 43m48-8 10-3M51 40l10 3'],
    rocket: ['M13 38C18 23 35 4 58 6 60 27 41 46 26 51Z','M22 25 9 26 3 40 15 37M38 43l-1 12-14 6 4-12M15 46Q6 47 6 58Q17 58 18 49M35 24a6 6 0 1 0 12 0 6 6 0 1 0-12 0M19 32l13 13'],
    heart: ['M32 57C22 50 4 37 4 22 4 7 22 2 32 16 42 2 60 7 60 22 60 37 42 50 32 57Z','M23 27v4m18-4v4M27 35q5 6 10 0']
  };
  let motif='star', pending=null;
  function paint() {
    c.fillStyle='#fffdf6'; c.fillRect(0,0,720,536);
    c.fillStyle=c.strokeStyle='#12263d';
    c.save(); c.translate(208,20); c.scale(4.75,4.75);
    c.lineWidth=3; c.lineCap='round'; c.lineJoin='round';
    for(const d of art[motif]) c.stroke(new Path2D(d));
    c.restore();
    const text=input.value.trim() || 'Çipik';
    let size=84;
    do { c.font='700 '+size--+'px Schibsted, sans-serif'; } while(c.measureText(text).width>625 && size>23);
    c.textAlign='center'; c.fillText(text,360,410,628);
    c.font='600 26px Schibsted, sans-serif'; c.letterSpacing='3px';
    c.fillText('ÇİPİK   ✳   BURAK.PM',360,487);
    c.letterSpacing='0px';
  }
  function reset() {
    pending?.cancel(); pending=null;
    lab.classList.remove('printing','printed');
    download.disabled=true; run.disabled=false;
  }
  function print() {
    reset(); paint();
    lab.classList.add('printing');
    run.disabled=true;
    const done = () => {
      pending=null;
      lab.classList.remove('printing'); lab.classList.add('printed');
      run.disabled=false; download.disabled=false;
    };
    if(reduced.matches || !ticket.animate) { done(); return; }
    pending = ticket.animate([
      {transform:'translateY(-102%)'},{transform:'translateY(-100%)',offset:.19},
      {transform:'translateY(0)'}
    ],{duration:1340,easing:'steps(30,end)',fill:'backwards'});
    pending.onfinish=done;
  }
  for(const [key,paths] of Object.entries(art)) {
    const b=document.createElement('button');
    b.type='button'; b.title=T['print.'+key]; b.setAttribute('aria-label',b.title);
    b.setAttribute('aria-pressed',String(motif===key));
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 64 64"><path d="'+paths.join(' ')+'"/></svg>';
    b.addEventListener('click',()=>{
      reset(); motif=key;
      for(const choice of choices.children) choice.setAttribute('aria-pressed',String(choice===b));
    });
    choices.append(b);
  }
  input.placeholder=T['print.name'];
  input.addEventListener('input',reset);
  input.addEventListener('keydown',e=>{ if(e.key==='Enter' && !e.isComposing && !run.disabled) print(); });
  run.addEventListener('click',print);
  download.addEventListener('click',()=>{
    const link=document.createElement('a');
    link.download='Cipik-'+motif+'.png'; link.href=ticket.toDataURL('image/png'); link.click();
  });
  function expand(open) {
    lab.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.querySelector('span').textContent=T[open?'aria.close':'print.try'];
    $('[data-sheet-glyph]').hidden=open;
    sheet.scrollTop=0;
    if(open) print(); else reset();
  }
  toggle.addEventListener('click',()=>expand(lab.hidden));
  sheet.addEventListener('close',()=>expand(false));
})();
