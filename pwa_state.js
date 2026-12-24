(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.K5PWAState=api;})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  function storageKey(eventId,childId){return `k5q:v1:${eventId}:${childId}`;}
  function normalizeAnswersForBranching(input){
    const a=JSON.parse(JSON.stringify(input||{}));
    if(a['1']!=='right') a['2']=null;
    if(a['37']==='感じない' || a['37']==null) a['38']=null;
    return a;
  }
  function required(no,answers){
    if(String(no)==='2') return answers['1']==='right';
    if(String(no)==='38') return answers['37']!=null && answers['37']!=='感じない';
    return true;
  }
  function completionProgress(input,questions){
    const answers=normalizeAnswersForBranching(input);
    let requiredCount=0, answered=0; const missingNos=[];
    for(const q of questions){
      if(!required(q.no,answers)) continue; requiredCount++;
      const v=answers[q.no]; const ok=q.type==='multi' ? Array.isArray(v)&&v.length>0 : v!=null && v!=='';
      if(ok) answered++; else missingNos.push(q.no);
    }
    return {required:requiredCount,answered,missing:missingNos.length,missingNos};
  }
  function buildSavedRecord({event_id,child_id,metadata,answers,note='',answer_qr=null,completed_at=null}){
    return {schema:'K5PWA2',event_id,child_id,metadata:metadata||{},answers:normalizeAnswersForBranching(answers||{}),note:String(note||''),answer_qr,completed_at,saved_at:new Date().toISOString()};
  }
  function migrateSavedRecord(record){
    if(!record||typeof record!=='object') throw new Error('invalid saved record');
    return buildSavedRecord({event_id:record.event_id,child_id:record.child_id,metadata:record.metadata||{},answers:record.answers||{},note:record.note||'',answer_qr:record.answer_qr||null,completed_at:record.completed_at||null});
  }
  return {storageKey,normalizeAnswersForBranching,completionProgress,buildSavedRecord,migrateSavedRecord};
});
