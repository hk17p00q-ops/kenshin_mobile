(() => {
  'use strict';
  const C = window.K5QCodec, S = window.K5PWAState, QR = window.K5QRCore;
  const $ = id => document.getElementById(id);
  const steps = [
    ['健診歴・運動',1,5],['ことば・理解',6,10],['会話・行動',11,15],
    ['集団・対人',16,20],['体調・生活',21,25],['食事・歯・排泄',26,30],
    ['睡眠・家庭環境',31,35],['子育ての感じ方',36,40],['地域・暮らし・家庭',41,44]
  ];
  // Reserved fictional identifiers, never taken from URL or personal information.
  const demo = Object.freeze({event_id:'DEMO-K5',child_id:'DEMO-001'});
  let questions = [], answers = {}, step = 0, payload = '', fromReview = false;
  const normalize = () => { answers = S.normalizeAnswersForBranching(answers); };
  const required = q => C.isQuestionRequired(q.no,answers);
  const answered = q => q.type==='multi' ? Array.isArray(answers[q.no]) && answers[q.no].length>0 : answers[q.no]!=null && answers[q.no]!== '';
  const range = (i=step) => questions.filter(q=>+q.no>=steps[i][1] && +q.no<=steps[i][2]);
  function view(name) {
    for (const v of ['welcome','questionnaire','review','ticket']) $(v).hidden = v!==name;
    window.scrollTo(0,0);
  }
  function updateProgress(){
    const p = S.completionProgress(answers,questions);
    $('step-number').textContent = 'ステップ '+(step+1)+' / '+steps.length;
    $('answer-count').textContent = p.answered+' / '+p.required+' 項目回答済み';
    $('step-title').textContent = steps[step][0];
    $('progress').value = p.required ? p.answered/p.required*100 : 0;
  }
  function choice(q,value,label) {
    const b=document.createElement('button'); b.type='button'; b.className='choice';
    const selected = q.type==='multi' ? (answers[q.no]||[]).includes(value) : answers[q.no]===value;
    b.setAttribute('aria-pressed',String(selected));
    const span=document.createElement('span'); span.textContent=label;
    const mark=document.createElement('span'); mark.className='mark'; mark.textContent='✓'; mark.setAttribute('aria-hidden','true');
    b.append(span,mark); b.addEventListener('click',()=>{
      payload='';
      if(q.type==='multi'){
        const list=Array.isArray(answers[q.no]) ? answers[q.no].slice() : [];
        if(list.includes(value)) answers[q.no]=list.filter(v=>v!==value);
        else if(value==='いずれも該当しない') answers[q.no]=[value];
        else answers[q.no]=list.filter(v=>v!=='いずれも該当しない').concat(value);
        if(!answers[q.no].length) answers[q.no]=null;
      } else answers[q.no]=value;
      normalize();
      // Rebuild only when a conditional question changes visibility.
      if(q.no==='1'||q.no==='37') renderStep();
      else {
        const group=b.parentElement;
        [...group.children].forEach((btn,i)=>{
          const v=q.type==='check' ? ['left','right'][i] : q.options.filter(Boolean)[i];
          btn.setAttribute('aria-pressed',String(q.type==='multi' ? (answers[q.no]||[]).includes(v) : answers[q.no]===v));
        });
        b.closest('.question-card').classList.remove('missing');
        $('step-warning').hidden=true;
        updateProgress();
      }
    });
    return b;
  }
  function renderStep() {
    updateProgress(); $('step-warning').hidden=true;
    const area=$('questions'); area.replaceChildren();
    for(const q of range().filter(required)){
      const card=document.createElement('article'); card.className='panel question-card'; card.id='q'+q.no;
      const no=document.createElement('span'); no.className='question-number'; no.textContent='Q'+q.no;
      const title=document.createElement('h3'); title.textContent=q.text; title.id='label'+q.no;
      const group=document.createElement('div'); group.className='choice-list'+(q.type==='check'?' two':q.type==='multi'?' multi':'');
      group.setAttribute('role','group'); group.setAttribute('aria-labelledby',title.id);
      if(q.type==='check'){group.append(choice(q,'left',q.left),choice(q,'right',q.right));}
      else q.options.filter(Boolean).forEach(v=>group.append(choice(q,v,v)));
      card.append(no,title,group);area.append(card);
    }
    $('prev').disabled=step===0&&!fromReview;
    $('prev').textContent=fromReview?'確認へ戻る':'前へ';
    $('next').textContent=fromReview||step===steps.length-1?'回答内容を確認':'次へ';
  }
  function goQuestion(i,review=false,no=null){
    step=i;fromReview=review;view('questionnaire');renderStep();
    if(no) requestAnimationFrame(()=>$('q'+no)?.scrollIntoView({block:'start'}));
  }
  function missingInStep(){
    return range().find(q=>required(q)&&!answered(q));
  }
  function showMissing(q){
    $('step-warning').textContent='Q'+q.no+' に回答してください。';
    $('step-warning').hidden=false;
    const card=$('q'+q.no);card.classList.add('missing');card.scrollIntoView({block:'start'});
    card.querySelector('button')?.focus({preventScroll:true});
  }
  function labelAnswer(q){
    if(!required(q)) return '回答不要';
    if(!answered(q)) return '未回答';
    if(q.type==='check')return answers[q.no]==='left'?q.left:q.right;
    if(q.type==='multi')return answers[q.no].join('、');
    return answers[q.no];
  }
  function review(){
    normalize();const p=S.completionProgress(answers,questions);const check=C.validateCompletion(answers,questions);
    view('review');$('review-status').textContent=check.ok?'必要な'+p.required+'項目の回答がそろいました。':'未回答の項目があります。';
    $('finish').disabled=$('finish-bottom').disabled=!check.ok;
    const list=$('review-list');list.replaceChildren();
    steps.forEach((s,i)=>{
      const section=document.createElement('section');section.className='panel review-section';
      const heading=document.createElement('h3');heading.textContent=s[0];section.append(heading);
      for(const q of range(i)){
        const row=document.createElement('div');row.className='review-row';
        const content=document.createElement('div');
        const name=document.createElement('p');name.className='question';name.textContent='Q'+q.no+' '+q.text;
        const value=document.createElement('p');value.className='review-answer';value.textContent=labelAnswer(q);
        content.append(name,value);row.append(content);
        if(required(q)){
          const edit=document.createElement('button');edit.textContent='修正';edit.setAttribute('aria-label','Q'+q.no+' の回答を修正');
          edit.onclick=()=>goQuestion(i,true,q.no);row.append(edit);
        }
        section.append(row);
      }
      list.append(section);
    });
  }
  function sample(){
    answers={};
    for(const q of questions){
      answers[q.no]=q.type==='check'?'left':q.type==='select'?q.options.filter(Boolean)[0]:['いずれも該当しない'];
    }
    // Fictional example exercises conditional and multiple-choice data.
    Object.assign(answers,{'1':'right','2':'left','12':'right','15':'right','27':'仕上げ磨きをしている','37':'時々感じる','38':'left','39':'時々ある','42':'普通'});
    normalize();payload=''; review();
  }
  function renderQr(target,ideal) {
    const qr=new QR(-1,0);qr.addData(payload);qr.make();
    const n=qr.getModuleCount(), quiet=4, cell=Math.max(4,Math.floor(ideal/(n+2*quiet)));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=(n+2*quiet)*cell;
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','展示用問診回答QRコード');
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))ctx.fillRect((c+quiet)*cell,(r+quiet)*cell,cell,cell);
    target.replaceChildren(canvas);return canvas;
  }
  function finish(){
    normalize();if(!C.validateCompletion(answers,questions).ok){review();return;}
    try{
      payload=C.encodeAnswerQr({...demo,completed_at:Math.floor(Date.now()/1000),answers,questions});
      renderQr($('qr-output'),400);$('ticket-id').textContent=demo.child_id;view('ticket');
    }catch(error){payload='';$('review-status').textContent='QRコードを作成できませんでした。もう一度お試しください。';console.error(error);}
  }
  function reset(){
    if(!window.confirm('入力した回答を消して、最初からやり直しますか？'))return;
    answers={};payload='';fromReview=false;step=0;$('qr-output').replaceChildren();$('qr-large').replaceChildren();view('welcome');
  }
  $('start').onclick=()=>{answers={};payload='';goQuestion(0);};
  $('sample').onclick=sample;
  $('prev').onclick=()=>{if(fromReview){review();return;}if(step>0)goQuestion(step-1);};
  $('next').onclick=()=>{const m=missingInStep();if(m){showMissing(m);return;}if(fromReview||step===steps.length-1)review();else goQuestion(step+1);};
  $('review-back').onclick=()=>goQuestion(0);
  $('finish').onclick=$('finish-bottom').onclick=finish;
  $('edit').onclick=()=>{payload='';$('qr-output').replaceChildren();review();};
  $('quit').onclick=$('reset').onclick=reset;
  $('large').onclick=()=>{renderQr($('qr-large'),650);$('qr-dialog').showModal();};
  $('close').onclick=()=>$('qr-dialog').close();
  $('download').onclick=()=>{const canvas=$('qr-output').querySelector('canvas');if(!canvas)return;const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='kenshin_demo_qr.png';a.click();};
  async function init(){
    try{
      const r=await fetch('./questions.json',{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);
      questions=await r.json();
      if(questions.length!==44||questions.some((q,i)=>q.no!==String(i+1)))throw Error('Question definition mismatch');
      $('start').disabled=$('sample').disabled=false;$('load-status').hidden=true;
    }catch(error){$('load-status').textContent='問診票を読み込めませんでした。ページを再読み込みしてください。';console.error(error);}
  }
  init();
})();
