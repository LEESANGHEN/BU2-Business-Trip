/* ── 모달 ── */
var _selCol='purple',_dragIdx=null;
var _editExtSeq=null; // 현재 인라인 수정 중인 연장 회차 (null이면 없음)
var _smIsEdit=false; // 출장 모달이 수정 모드인지(신규 등록 모드에서만 기존 회차 값 자동 채움을 시도)
function openModal(t){if(t==='schedule'){_editExtSeq=null;showSM(null);}else if(t==='event')showEM(null);else showSiteM();}
function openEditSc(id){var s=S.schedules.find(function(x){return x.id===id;});if(s){_editExtSeq=null;showSM(s);}}
function openEditEv(id){var e=S.events.find(function(x){return x.id===id;});if(e)showEM(e);}
function mw(inner,wide){document.getElementById('mc').innerHTML='<div class="mover"><div class="modal'+(wide?' wide':'')+'">'+inner+'</div></div>';}
function cm(){document.getElementById('mc').innerHTML='';_selCol='purple';_dragIdx=null;}

/* 이벤트 모달 */
var _evModalType='event'; // 'event' | 'work'
function showEM(ex, exWt){
  // ex = 기존 이벤트, exWt = 기존 작업
  var ie=!!(ex||exWt);
  var initType = exWt ? 'work' : 'event';
  _evModalType = initType;
  _selCol = ex ? (ex.colorId||'purple') : 'purple';

  var curProjId = ex ? ex.projectId : (exWt ? exWt.projectId : null);
  var curSiteId=null;
  if(curProjId){var _pr=S.projects.find(function(p){return p.id===curProjId;});if(_pr)curSiteId=_pr.siteId;}
  var eso=_sitesWithProjects().map(function(s){return '<option value="'+_esc(s.id)+'"'+(s.id===curSiteId?' selected':'')+'>'+_esc(s.name)+'</option>';}).join('');
  var sw=EVC.map(function(c){return '<div class="csw'+(c.id===_selCol?' sel':'')+'" style="background:'+c.bg+'" data-cid="'+c.id+'" id="sw_'+c.id+'"></div>';}).join('');

  var todayStr=TODAY.getFullYear()+'-'+String(TODAY.getMonth()+1).padStart(2,'0')+'-'+String(TODAY.getDate()).padStart(2,'0');

  var html='<div class="mtit">'+(ie?'이벤트 / 작업 수정':'이벤트 / 작업 등록')+'</div>';
  // 유형 탭
  html+='<div class="ev-type-sel">'
    +'<button class="ev-type-btn'+(initType==='event'?' on':'')+'" id="evtab_event" onclick="switchEvTab(\'event\')">★ 주요 이벤트</button>'
    +'<button class="ev-type-btn'+(initType==='work'?' on':'')+'" id="evtab_work" onclick="switchEvTab(\'work\')">▣ 작업</button>'
    +'</div>';
  html+='<div class="fg"><label class="fl">사이트</label><select id="fe_site">'+eso+'</select></div>';
  html+='<div class="fg"><label class="fl">프로젝트</label><select id="fe_proj"></select></div>';

  // ── 주요 이벤트 섹션
  html+='<div id="fe_event_sec" style="display:'+(initType==='event'?'block':'none')+'">';
  html+='<div class="fg"><label class="fl">날짜</label><input type="date" id="fe_date" value="'+(ex?ex.date:todayStr)+'"></div>';
  html+='<div class="fg"><label class="fl">이벤트 제목</label><input type="text" id="fe_title" value="'+_esc(ex?ex.title:'')+'" placeholder="예: 양산시작, 고객 방문"></div>';
  html+='<div class="fg"><label class="fl">색상</label><div class="crow">'+sw+'</div></div>';
  html+='</div>';

  // ── 작업 섹션
  var wt=exWt||{};
  var wtDays=exWt?dd(wt.start,wt.end)+' 일':'-';
  var wtDateInfo=exWt?(fmtFull(wt.start)+' → '+fmtFull(wt.end)):'';
  html+='<div id="fe_work_sec" style="display:'+(initType==='work'?'block':'none')+'">';
  html+='<div class="fg"><label class="fl">작업 제목</label><input type="text" id="fw_title" value="'+_esc(exWt?wt.title:'')+'" placeholder="예: 비전 파라미터 최적화, 알람 점검"></div>';
  html+='<div class="fg"><label class="fl">그룹(라인)</label><input type="text" id="fw_group" value="'+_esc(exWt?(wt.group||''):'')+'" placeholder="예: #5 — 같은 그룹은 같은 줄에 이어서 표시"></div>';
  html+='<div class="fr">'
    +'<div class="fg"><label class="fl">시작일 (YYYY-MM-DD)</label><input type="text" id="fw_start" value="'+(exWt?wt.start:todayStr)+'" maxlength="10" oninput="fmtDateInput(this);calcWD()" style="font-family:monospace;letter-spacing:1px"></div>'
    +'<div class="fg"><label class="fl">종료일 (YYYY-MM-DD)</label><input type="text" id="fw_end" value="'+(exWt?wt.end:todayStr)+'" maxlength="10" oninput="fmtDateInput(this);calcWD()" style="font-family:monospace;letter-spacing:1px"></div>'
    +'</div>';
  html+='<div class="dbox"><span id="fw_datebox" style="color:#ccc">'+wtDateInfo+'</span>'+(wtDateInfo?' &nbsp; ':'')+'기간: <span id="fw_days" style="font-weight:500">'+wtDays+'</span></div>';
  html+='<div class="fg"><label class="fl">담당자 / 비고</label><input type="text" id="fw_note" value="'+_esc(exWt?wt.note:'')+'" placeholder="예: 김성민, 전 라인 점검"></div>';
  // 작업 색상
  var sw2=EVC.map(function(c){return '<div class="csw'+(c.id===(exWt?wt.colorId||'blue':'blue')?' sel':'')+'" style="background:'+c.bg+'" data-cid="'+c.id+'" id="sww_'+c.id+'"></div>';}).join('');
  html+='<div class="fg"><label class="fl">색상</label><div class="crow" id="fw_colors">'+sw2+'</div></div>';
  html+='</div>';

  html+='<div class="mfoot">';
  if(ie) html+='<button class="btn red sm" id="fe_del">삭제</button>';
  html+='<button class="btn sm" id="fe_cancel">취소</button>';
  html+='<button class="btn sm pri" id="fe_save">'+(ie?'수정 완료':'등록')+'</button>';
  html+='</div>';
  mw(html);
  document.getElementById('fe_site').onchange=function(){_populateProjSelect('fe_site','fe_proj');};
  _populateProjSelect('fe_site','fe_proj',curProjId);

  // 이벤트 탭 버튼
  document.querySelectorAll('.csw').forEach(function(btn){
    btn.addEventListener('click',function(){selC(this.getAttribute('data-cid'));});
  });
  document.querySelectorAll('#fw_colors .csw').forEach(function(btn){
    btn.addEventListener('click',function(){selCW(this.getAttribute('data-cid'));});
  });
  document.getElementById('fe_cancel').onclick=function(){cm();};
  document.getElementById('fe_save').onclick=function(){
    if(_evModalType==='event') saveEv(ex?ex.id:null);
    else saveWt(exWt?exWt.id:null);
  };
  if(ie){
    document.getElementById('fe_del').onclick=function(){
      if(_evModalType==='event'&&ex) delEv(ex.id);
      else if(exWt) delWt(exWt.id);
    };
  }
  if(initType==='work') calcWD();
}
function switchEvTab(t){
  _evModalType=t;
  document.getElementById('evtab_event').className='ev-type-btn'+(t==='event'?' on':'');
  document.getElementById('evtab_work').className='ev-type-btn'+(t==='work'?' on':'');
  document.getElementById('fe_event_sec').style.display=t==='event'?'block':'none';
  document.getElementById('fe_work_sec').style.display=t==='work'?'block':'none';
}
function selC(id){
  _selCol=id;
  document.querySelectorAll('.csw').forEach(function(e){
    if(e.id&&e.id.indexOf('sw_')===0) e.classList.toggle('sel',e.id==='sw_'+id);
  });
}
var _selColW='blue';
function selCW(id){
  _selColW=id;
  document.querySelectorAll('#fw_colors .csw').forEach(function(e){e.classList.toggle('sel',e.getAttribute('data-cid')===id);});
}
function calcWD(){
  var s=document.getElementById('fw_start').value;
  var e=document.getElementById('fw_end').value;
  var re=/^\d{4}-\d{2}-\d{2}$/;
  if(s&&e&&re.test(s)&&re.test(e)&&s<=e){
    document.getElementById('fw_days').textContent=dd(s,e)+' 일';
    var db=document.getElementById('fw_datebox');if(db)db.textContent=fmtFull(s)+' → '+fmtFull(e);
  }
}
function saveEv(exId){
  var projId=document.getElementById('fe_proj').value;
  var date=document.getElementById('fe_date').value;
  var title=document.getElementById('fe_title').value.trim();
  if(!projId||!date||!title){alert('모든 항목을 입력하세요.');return;}
  if(exId){
    var i=S.events.findIndex(function(e){return e.id===exId;});
    S.events[i]=_touch({id:exId,projectId:projId,date:date,title:title,colorId:_selCol});
  } else {
    S.events.push(_touch({id:genId('e',S.events),projectId:projId,date:date,title:title,colorId:_selCol}));
  }
  saveData();cm();renderAll();
}
function saveWt(exId){
  var projId=document.getElementById('fe_proj').value;
  var title=document.getElementById('fw_title').value.trim();
  var start=document.getElementById('fw_start').value;
  var end=document.getElementById('fw_end').value;
  var note=document.getElementById('fw_note').value.trim();
  var group=document.getElementById('fw_group').value.trim();
  var dateRe=/^\d{4}-\d{2}-\d{2}$/;
  // 색상: fw_colors 내 sel 찾기
  var selBtn=document.querySelector('#fw_colors .csw.sel');
  var colorId=selBtn?selBtn.getAttribute('data-cid'):'blue';
  if(!projId||!title||!start||!end){alert('모든 항목을 입력하세요.');return;}
  if(!dateRe.test(start)||!dateRe.test(end)){alert('날짜 형식이 올바르지 않아요.\n예: 2026-04-01');return;}
  if(start>end){alert('종료일이 시작일보다 빠릅니다.');return;}
  if(exId){
    var i=S.workTasks.findIndex(function(w){return w.id===exId;});
    S.workTasks[i]=_touch({id:exId,projectId:projId,title:title,start:start,end:end,note:note,colorId:colorId,group:group});
  } else {
    S.workTasks.push(_touch({id:genId('wt',S.workTasks),projectId:projId,title:title,start:start,end:end,note:note,colorId:colorId,group:group}));
  }
  saveData();cm();renderAll();
}
function delEv(id){if(!confirm('이벤트를 삭제할까요?'))return;S.events=S.events.filter(function(e){return e.id!==id;});_markDeleted('events',id);saveData();cm();renderAll();}
function delWt(id){if(!confirm('작업을 삭제할까요?'))return;S.workTasks=S.workTasks.filter(function(w){return w.id!==id;});_markDeleted('workTasks',id);saveData();cm();renderAll();}
function openEditWt(id){var w=S.workTasks.find(function(x){return x.id===id;});if(w)showEM(null,w);}

/* 출장 모달 */
function _scheduleSiblings(sc){
  if(!sc)return[];
  if(!sc.batchId)return[sc];
  return S.schedules.filter(function(s){return s.batchId===sc.batchId;});
}
// 연장 섹션: 같은 출장(회차) 안에서 이어서 더 머무는 것만 다룬다(최대 2회, 항상 연속).
// N회차(재출장)는 별개 레코드로 "+ 출장 등록"에서 회차를 선택해 등록한다 — occSeqOptsHtml/saveSc 참고.
function _extSectionHtml(ex){
  var exts=ex.extensions||[];
  var html='<div class="fg" style="border-top:1px solid var(--bd-light);padding-top:8px;margin-top:2px">';
  html+='<label class="fl">현장 연장 (진행 중인 이 출장을 이어서 더 머무는 경우)</label>';
  var prevEnd=ex.origEnd||ex.end;
  if(exts.length){
    html+='<div style="font-size:11px;color:var(--tx-muted);margin-bottom:4px">최초 계획 복귀일: '+fmtFull(prevEnd)+'</div>';
    exts.forEach(function(e){
      var minEnd=_addDaysStr(prevEnd,1);
      if(_editExtSeq===e.seq){
        html+='<div style="display:flex;gap:5px;margin-bottom:4px;align-items:center">'
          +'<span style="font-size:12px;flex-shrink:0">'+e.seq+'차 연장</span>'
          +'<input type="date" id="f_extEditEnd_'+e.seq+'" value="'+e.end+'" min="'+minEnd+'" style="width:150px">'
          +'<input type="text" id="f_extEditNote_'+e.seq+'" value="'+_esc(e.note||'')+'" placeholder="사유(선택)" style="flex:1">'
          +'<button class="btn sm pri" type="button" onclick="saveEditExtension(\''+ex.id+'\','+e.seq+')">저장</button>'
          +'<button class="btn sm" type="button" onclick="cancelEditExtension(\''+ex.id+'\')">취소</button>'
          +'</div>';
      } else {
        html+='<div style="display:flex;gap:6px;align-items:center;margin-bottom:2px">'
          +'<span style="font-size:12px;flex:1">'+e.seq+'차 연장 → <b>'+fmtFull(e.end)+'</b>'+(e.note?' · '+_esc(e.note):'')+'</span>'
          +'<button class="btn sm" type="button" onclick="startEditExtension(\''+ex.id+'\','+e.seq+')">수정</button>'
          +'<button class="btn sm red" type="button" onclick="deleteExtension(\''+ex.id+'\','+e.seq+')">삭제</button>'
          +'</div>';
      }
      prevEnd=e.end;
    });
  }
  if(exts.length<2&&_editExtSeq===null){
    html+='<div style="display:flex;gap:5px;margin-top:6px">'
      +'<input type="date" id="f_extEnd" min="'+_addDaysStr(ex.end,1)+'" style="width:150px">'
      +'<input type="text" id="f_extNote" placeholder="사유(선택)" style="flex:1">'
      +'<button class="btn sm" id="f_extAdd" type="button">'+(exts.length+1)+'차 연장 등록</button>'
      +'</div>';
  } else if(exts.length>=2){
    html+='<div style="font-size:11px;color:var(--tx-muted)">최대 연장 횟수(2회)에 도달했습니다.</div>';
  }
  html+='</div>';
  return html;
}
function _occSeqOptsHtml(sel){
  return [1,2,3].map(function(n){return '<option value="'+n+'"'+(n===sel?' selected':'')+'>'+n+'회차</option>';}).join('');
}
function showSM(ex){
  var ie=!!ex;
  var initialProjNames=ie?_scheduleSiblings(ex).map(function(s){var p=S.projects.find(function(pp){return pp.id===s.projectId;});return p?p.name:'';}).filter(Boolean):[];
  var curType=ie?(ex.type||'hq'):'hq';
  var typeOpts=[['hq','본사'],['outsource','외주'],['localOutsource','현지외주'],['tech','기술'],['vision','비전'],['host','호스트']].map(function(t){return '<option value="'+t[0]+'"'+(curType===t[0]?' selected':'')+'>'+t[1]+'</option>';}).join('');
  var days=ie?dd(ex.start,ex.end)+' 일':'-';
  var dateInfo=ie?(fmtFull(ex.start)+' → '+fmtFull(ex.end)):'';
  var isHidden=ie&&ex.hidden?true:false;
  var isDomestic=ie&&ex.domestic?true:false;
  var todayIso=TODAY.getFullYear()+'-'+String(TODAY.getMonth()+1).padStart(2,'0')+'-'+String(TODAY.getDate()).padStart(2,'0');
  var html='<div class="mtit">'+(ie?'출장 일정 수정':'출장 일정 등록')+'</div>';
  // 사이트는 목록에서 고르거나 직접 입력한다. 목록에 없는 이름을 입력하면 저장할 때 사이트 관리에 자동으로 추가된다
  var grpOpts='<option value="">그룹 선택...</option>'+S.groups.map(function(g){return '<option value="'+_esc(g.id)+'">'+_esc(g.name)+'</option>';}).join('');
  html+='<div class="fg"><label class="fl">사이트</label>'
    +'<input type="text" id="f_site_name" list="f_site_dl" placeholder="사이트 선택 또는 직접 입력" autocomplete="off">'
    +'<datalist id="f_site_dl">'+_sortedSites().map(function(s){return '<option value="'+_esc(s.name)+'">';}).join('')+'</datalist>'
    +'<input type="hidden" id="f_site" value="">'
    +'<div id="f_site_new" style="display:none;margin-top:6px;padding:8px;border:1px solid var(--bd-main);border-radius:6px;background:var(--bg-deep)">'
    +'<div style="font-size:11px;color:#7aafee;margin-bottom:6px">＋ 새 사이트입니다. 등록하면 <b>사이트 관리</b>에 자동으로 추가됩니다.</div>'
    +'<div style="display:flex;gap:6px"><select id="f_site_grp" style="flex:1">'+grpOpts+'</select>'
    +'<input type="text" id="f_site_city" placeholder="세부 지역 (선택, 예: 구미)" autocomplete="off" style="flex:1"></div>'
    +'<div style="font-size:10px;color:var(--tx-muted);margin-top:4px">그룹은 간트차트 왼쪽 분류입니다. 국가와 색상은 선택한 그룹의 기존 사이트를 따라가며, 사이트 관리에서 언제든 바꿀 수 있습니다.</div>'
    +'</div></div>';
  html+='<div class="fg"><label class="fl">국내 여부</label><label class="chkrow" style="margin:0"><input type="checkbox" id="f_domestic"'+(isDomestic?' checked':'')+'>국내 출장 (현장이 아닌 국내에서 진행)</label><span id="f_dom_warn" style="display:none;font-size:10px;color:#d08020;margin-left:6px">⚠ 해외 사이트 — 출장일이 국내로 집계됩니다</span></div>';
  html+='<div class="fg"><label class="fl">프로젝트 (한 출장에 설비를 여러 개 함께 진행하면 + 추가로 늘리세요)</label>'
    +'<div id="f_proj_list" style="display:flex;flex-direction:column;gap:4px;max-height:180px;overflow-y:auto;padding:4px 0"></div>'
    +'<button type="button" class="btn sm" id="f_proj_add" style="margin-top:4px">+ 추가</button></div>';
  html+='<div class="fg"><label class="fl">업무 유형</label><input type="text" id="f_task" value="'+_esc(ie?ex.task:'')+'" placeholder="예: 셋업, 대응, 개조"></div>';
  html+='<div class="fg"><label class="fl">출장자 이름</label><input type="text" id="f_name" value="'+_esc(ie?ex.name:'')+'" placeholder="이름 입력"></div>';
  html+='<div class="fg"><label class="fl">회차</label><select id="f_occSeq">'+_occSeqOptsHtml(ie?(ex.occSeq||1):1)+'</select>'
    +'<div style="font-size:10px;color:var(--tx-muted);margin-top:3px">같은 사람이 같은 프로젝트로 기간을 두고 다시 출장 가는 경우 2회차/3회차를 선택해 별도로 등록하세요.</div></div>';
  html+='<div class="fg"><label class="fl">인원 구분</label><select id="f_type">'+typeOpts+'</select></div>';
  html+='<div class="fr"><div class="fg"><label class="fl">출발일</label><input type="date" id="f_start" value="'+(ie?ex.start:todayIso)+'"></div><div class="fg"><label class="fl">복귀일</label><input type="date" id="f_end" value="'+(ie?ex.end:todayIso)+'" min="'+(ie?ex.start:todayIso)+'"></div></div>';
  html+='<div class="dbox"><span id="f_datebox" style="color:#ccc">'+dateInfo+'</span>'+(dateInfo?' &nbsp; ':'')+'체류: <span id="f_days" style="font-weight:500">'+days+'</span></div>';
  if(ie){
    html+=_extSectionHtml(ex);
  }
  html+='<div class="fg"><label class="fl">메모 / 비고</label><input type="text" id="f_note" value="'+_esc(ie?ex.note:'')+'" placeholder="주의사항 등"></div>';
  // 그룹웨어 전자결재 해외/국내출장 품의서 문서번호 — 막대에는 표시하지 않고 이 칸에서만 본다(변경은 여러 건이면 쉼표로 구분)
  html+='<div class="fg"><label class="fl">그룹웨어 출장 품의서 (문서번호)</label>'
    +'<div class="fr" style="gap:6px">'
    +'<div class="fg"><label class="fl" style="font-size:10px">최초</label><input type="text" id="f_gw_first" value="'+_esc(ie?(ex.gwFirst||''):'')+'" placeholder="인텍플러스-2026-…" autocomplete="off"></div>'
    +'<div class="fg"><label class="fl" style="font-size:10px">변경 (여러 건은 쉼표)</label><input type="text" id="f_gw_change" value="'+_esc(ie?(ex.gwChanges||[]).join(', '):'')+'" placeholder="없음" autocomplete="off"></div>'
    +'<div class="fg"><label class="fl" style="font-size:10px">완료</label><input type="text" id="f_gw_done" value="'+_esc(ie?(ex.gwDone||''):'')+'" placeholder="출장 후 완료 품의서" autocomplete="off"></div>'
    +'</div></div>';
  html+='<label class="chkrow"><input type="checkbox" id="f_hidden"'+(isHidden?' checked':'')+'>간트차트에서 숨기기</label>';
  html+='<div class="mfoot">';
  if(ie) html+='<button class="btn red sm" id="f_del">삭제</button>';
  html+='<button class="btn sm" id="f_cancel">취소</button>';
  html+='<button class="btn sm pri" id="f_save">'+(ie?'수정 완료':'등록')+'</button>';
  html+='</div>';
  mw(html);
  _smIsEdit=ie;
  // 이벤트 등록
  function _updDomWarn(){var sid=document.getElementById('f_site').value;var reg=getSiteRegion(sid);var domCb=document.getElementById('f_domestic');var warn=document.getElementById('f_dom_warn');if(warn)warn.style.display=(domCb&&domCb.checked&&reg!=='국내'&&reg!=='기타')?'inline':'none';}
  var siteNameEl=document.getElementById('f_site_name');
  siteNameEl.oninput=function(){_smSyncSite();};
  siteNameEl.onchange=function(){_smSyncSite();var sid=document.getElementById('f_site').value;var reg=getSiteRegion(sid);var domCb=document.getElementById('f_domestic');if(domCb&&sid&&reg!=='국내'&&reg!=='기타'){domCb.checked=false;}_updDomWarn();};
  document.getElementById('f_domestic').onchange=function(){_updDomWarn();};
  document.getElementById('f_start').onchange=function(){document.getElementById('f_end').min=this.value;calcD();};
  document.getElementById('f_end').onchange=function(){calcD();};
  document.getElementById('f_name').onblur=function(){_prefillFromExisting();};
  document.getElementById('f_occSeq').onchange=function(){_prefillFromExisting();};
  document.getElementById('f_proj_add').onclick=function(){_addProjRow();};
  document.getElementById('f_cancel').onclick=function(){cm();};
  document.getElementById('f_save').onclick=function(){saveSc(ie?ex.id:null);};
  if(ie){
    document.getElementById('f_del').onclick=function(){delSc(ex.id);};
    var extBtn=document.getElementById('f_extAdd');
    if(extBtn) extBtn.onclick=function(){addExtension(ex.id);};
    var pr2=S.projects.find(function(p){return p.id===ex.projectId;});
    if(pr2) _smSetSite(pr2.siteId);
    upP(initialProjNames);
    setTimeout(function(){
      calcD(); // 수정 모드에서 초기 날짜 표시
      _updDomWarn(); // 해외 사이트 + 국내 체크 시 경고 표시
    },0);
  } else {
    upP();
    calcD(); // 신규 등록 모드 초기 날짜 표시
  }
}
/* ── 출장 등록의 사이트 입력: 기존 사이트를 고르거나 새 이름을 직접 입력 (새 이름은 저장 시 사이트 관리에 자동 추가) ── */
function _smFindSiteByName(name){
  var n=String(name||'').trim().toLowerCase(); if(!n) return null;
  return S.sites.find(function(s){return String(s.name||'').trim().toLowerCase()===n;})||null;
}
function _smSetSite(siteId){
  var s=S.sites.find(function(x){return x.id===siteId;});
  var nameEl=document.getElementById('f_site_name'), idEl=document.getElementById('f_site');
  if(nameEl) nameEl.value=s?s.name:'';
  if(idEl) idEl.value=s?s.id:'';
  var box=document.getElementById('f_site_new'); if(box) box.style.display='none';
}
// 입력한 이름이 기존 사이트면 숨은 id 값을 채우고, 아니면 비운 채 "새 사이트" 안내 상자를 보여준다
function _smSyncSite(){
  var nameEl=document.getElementById('f_site_name'), idEl=document.getElementById('f_site'), box=document.getElementById('f_site_new');
  if(!nameEl||!idEl) return;
  var name=nameEl.value.trim(), s=_smFindSiteByName(name);
  idEl.value=s?s.id:'';
  if(box) box.style.display=(name&&!s)?'block':'none';
}
// 그룹에 이미 있는 사이트들의 국가(가장 많은 값)와 색상을 따라간다 — 그룹이 비어 있으면 기타/기본색
function _smGroupDefaults(gid){
  var sites=S.sites.filter(function(s){return (s.groupId||'_none')===gid;});
  var cnt={}, best='기타', bestN=0;
  sites.forEach(function(s){var c=s.country||'기타'; cnt[c]=(cnt[c]||0)+1; if(cnt[c]>bestN){bestN=cnt[c];best=c;}});
  return {country:best,color:(sites[0]&&sites[0].color)||'#1558a0'};
}
// 저장 직전에 호출: 새 이름이면 사이트를 만들고 id를 돌려준다. 입력이 잘못됐으면 null(알림 표시)
function _smEnsureSite(){
  var name=(document.getElementById('f_site_name').value||'').trim();
  if(!name){ alert('사이트를 입력하거나 선택하세요.'); return null; }
  var existing=_smFindSiteByName(name);
  if(existing){ document.getElementById('f_site').value=existing.id; return existing.id; }
  var gid=(document.getElementById('f_site_grp')||{}).value;
  if(!gid){ alert('새 사이트입니다. 사이트 관리에 추가할 그룹을 선택하세요.'); return null; }
  var city=((document.getElementById('f_site_city')||{}).value||'').trim();
  var def=_smGroupDefaults(gid);
  var baseId=name.replace(/[^a-zA-Z0-9가-힣]/g,'_').replace(/_+/g,'_').replace(/^_|_$/g,'')||'site';
  var newId=baseId,n=2;
  while(S.sites.find(function(s){return s.id===newId;})||_isDeleted('sites',newId)) newId=baseId+'_'+n++;
  var rec={id:newId,name:name,color:def.color,groupId:gid,country:def.country};
  if(city) rec.region=city;
  S.sites.push(_touch(rec));
  document.getElementById('f_site').value=newId;
  return newId;
}
/* 사이트/프로젝트 select 공용 정렬(가나다순) + 프로젝트 목록 갱신 */
function _sortedSites(){return S.sites.slice().sort(function(a,b){return a.name.localeCompare(b.name,'ko');});}
function _sitesWithProjects(){return _sortedSites().filter(function(s){return S.projects.some(function(p){return p.siteId===s.id;});});}
function _populateProjSelect(siteSelId,projSelId,curProjId){
  var sid=document.getElementById(siteSelId).value;
  var ps=S.projects.filter(function(p){return p.siteId===sid;}).sort(function(a,b){return a.name.localeCompare(b.name,'ko');});
  document.getElementById(projSelId).innerHTML=ps.length?ps.map(function(p){return '<option value="'+_esc(p.id)+'"'+(curProjId&&p.id===curProjId?' selected':'')+'>'+_esc(p.name)+'</option>';}).join(''):'<option value="">해당 사이트에 프로젝트 없음</option>';
}
// 프로젝트 입력 칸: 사이트에 미리 등록된 프로젝트 목록이 아니라, 출장 등록 시 이름을 직접 입력한다
// (여러 설비를 함께 진행하면 + 추가로 칸을 늘림) — 저장 시 _resolveProjIds()가 이름으로 찾거나 새로 만든다.
function upP(initialNames){
  _renderProjRows(initialNames&&initialNames.length?initialNames:['']);
}
function _renderProjRows(names){
  var list=document.getElementById('f_proj_list');
  if(!list)return;
  list.innerHTML=names.map(function(nm,i){
    return '<div class="mrow" style="margin:0;gap:4px">'
      +'<input type="text" class="f_proj_inp" value="'+_esc(nm)+'" placeholder="프로젝트명 입력" style="flex:1">'
      +(names.length>1?'<button type="button" class="btn sm red" onclick="_removeProjRow('+i+')">×</button>':'')
      +'</div>';
  }).join('');
  Array.prototype.slice.call(list.querySelectorAll('.f_proj_inp')).forEach(function(inp){
    inp.onblur=function(){_prefillFromExisting();};
  });
}
function _allProjRowValues(){
  var list=document.getElementById('f_proj_list');
  if(!list)return[];
  return Array.prototype.slice.call(list.querySelectorAll('.f_proj_inp')).map(function(inp){return inp.value;});
}
function _addProjRow(){
  var vals=_allProjRowValues();
  vals.push('');
  _renderProjRows(vals);
  var inputs=document.querySelectorAll('#f_proj_list .f_proj_inp');
  if(inputs.length) inputs[inputs.length-1].focus();
}
function _removeProjRow(idx){
  var vals=_allProjRowValues();
  vals.splice(idx,1);
  _renderProjRows(vals.length?vals:['']);
}
function _readProjectNamesFromForm(){
  return _allProjRowValues().map(function(v){return v.trim();}).filter(Boolean);
}
// 저장 시점에만 호출: 입력한 이름으로 현재 사이트의 프로젝트를 찾고, 없으면 새로 만든다
function _resolveProjIds(){
  var siteId=document.getElementById('f_site').value;
  var names=_readProjectNamesFromForm();
  return names.map(function(nm){
    var existing=S.projects.find(function(p){return p.siteId===siteId&&p.name===nm;});
    if(existing)return existing.id;
    var newId=_createProjectId(nm);
    S.projects.push(_touch({id:newId,siteId:siteId,name:nm}));
    return newId;
  });
}
// 신규 등록 모드에서 이름+프로젝트가 기존 출장(다른 회차)과 일치하면 인원 구분/국내 여부만
// 그 기존 기록에서 자동으로 가져와 채운다. 업무 유형은 회차마다 실제로 다를 수 있어서
// (예: 1회차 셋업 설치 → 2회차 점검/보수) 자동으로 채우지 않고 매번 직접 입력하게 둔다.
function _prefillFromExisting(){
  if(_smIsEdit) return;
  var nameEl=document.getElementById('f_name');
  if(!nameEl) return;
  var name=nameEl.value.trim();
  if(!name) return;
  var siteId=document.getElementById('f_site').value;
  var projNames=_readProjectNamesFromForm();
  if(!projNames.length) return;
  var match=S.schedules.find(function(s){
    if(s.name!==name) return false;
    var proj=S.projects.find(function(p){return p.id===s.projectId;});
    return proj&&proj.siteId===siteId&&projNames.indexOf(proj.name)>=0;
  });
  if(!match) return;
  var typeEl=document.getElementById('f_type');
  if(typeEl) typeEl.value=match.type||typeEl.value;
  var domEl=document.getElementById('f_domestic');
  if(domEl&&!domEl.checked) domEl.checked=!!match.domestic;
}
function fmtDateInput(el){
  // 숫자만 남기고 자동으로 - 삽입: 20260401 → 2026-04-01
  var v=el.value.replace(/[^0-9]/g,'');
  if(v.length>4) v=v.slice(0,4)+'-'+v.slice(4);
  if(v.length>7) v=v.slice(0,7)+'-'+v.slice(7);
  el.value=v.slice(0,10);
}
function calcD(){
  if(!document.getElementById('f_start')) return;   // 창이 이미 닫힘
  var s=document.getElementById('f_start').value;
  var e=document.getElementById('f_end').value;
  var re=/^\d{4}-\d{2}-\d{2}$/;
  var fs=document.getElementById('f_start');
  var fe=document.getElementById('f_end');
  if(fs) fs.style.borderColor=(!s||re.test(s))?'#3a3a44':'#b52020';
  if(fe) fe.style.borderColor=(!e||re.test(e))?'#3a3a44':'#b52020';
  if(s&&e&&re.test(s)&&re.test(e)){
    if(s<=e){
      document.getElementById('f_days').textContent=dd(s,e)+' 일';
      var db=document.getElementById('f_datebox');
      if(db)db.textContent=fmtFull(s)+' → '+fmtFull(e);
      if(fe) fe.style.borderColor='#3a3a44';
    } else {
      if(fe) fe.style.borderColor='#b52020';
      document.getElementById('f_days').textContent='날짜 오류';
    }
  }
}
/* 복귀일을 직접 바꿨을 때 연장 기록(extensions)도 새 복귀일에 맞춘다 */
function _fitExtensions(r,end){
  if(!r.extensions||!r.extensions.length||end===r.end) return;
  if(r.origEnd&&end<=r.origEnd){ delete r.extensions; delete r.origEnd; return; }
  var kept=r.extensions.filter(function(e){return e.end<end;});
  if(kept.length<r.extensions.length) kept.push(Object.assign({},r.extensions[kept.length],{end:end}));
  else kept[kept.length-1]=Object.assign({},kept[kept.length-1],{end:end});
  r.extensions=kept;
}
function saveSc(exId){
  var task=document.getElementById('f_task').value.trim();
  var name=document.getElementById('f_name').value.trim();
  var occSeq=parseInt(document.getElementById('f_occSeq').value,10)||1;
  var type=document.getElementById('f_type').value;
  var start=document.getElementById('f_start').value;
  var end=document.getElementById('f_end').value;
  var note=document.getElementById('f_note').value.trim();
  var hidden=document.getElementById('f_hidden').checked;
  var domestic=document.getElementById('f_domestic').checked;
  var gwF=((document.getElementById('f_gw_first')||{}).value||'').trim();
  var gwC=((document.getElementById('f_gw_change')||{}).value||'').split(/[,，]/).map(function(s){return s.trim();}).filter(Boolean);
  var gwD=((document.getElementById('f_gw_done')||{}).value||'').trim();
  function _gwApply(rec){
    // 입력 칸 밖에 연결돼 있던 문서번호(gwDocs)는 지우지 않는다
    var shown=[rec.gwFirst].concat(rec.gwChanges||[],[rec.gwDone]);
    var extra=(rec.gwDocs||[]).filter(function(d){return shown.indexOf(d)<0;});
    rec.gwFirst=gwF; rec.gwChanges=gwC; rec.gwDone=gwD;
    var all=[gwF].concat(gwC,[gwD]).filter(Boolean);
    extra.forEach(function(d){if(all.indexOf(d)<0)all.push(d);});
    rec.gwDocs=all;
  }
  var dateRe=/^\d{4}-\d{2}-\d{2}$/;
  if(!_readProjectNamesFromForm().length||!task||!name||!start||!end){alert('필수 항목을 모두 입력하세요(프로젝트명을 최소 1개 입력하세요).');return;}
  if(!dateRe.test(start)||!dateRe.test(end)){alert('날짜 형식이 올바르지 않아요.\n예: 2026-04-01');return;}
  if(start>end){alert('복귀일이 출발일보다 빠릅니다.');return;}
  // 검증을 모두 통과한 뒤에야 새 사이트/프로젝트를 만든다 (실패한 등록이 사이트 관리에 빈 항목을 남기지 않도록)
  if(!_smEnsureSite()) return;
  var projIds=_resolveProjIds();
  if(exId){
    var ex=S.schedules.find(function(s){return s.id===exId;});
    if(!ex)return;
    var siblings=_scheduleSiblings(ex);
    var batchId=ex.batchId;
    if(!batchId&&projIds.length>1) batchId=genId('sb');
    var keepIds=[];
    var exBefore=deepCopy(ex), endChanged=(end!==exBefore.end);   // 복귀일을 안 바꿨으면 각 기록의 복귀일(연장 포함)을 유지
    siblings.forEach(function(sib){
      if(projIds.indexOf(sib.projectId)>=0){
        sib.task=task;sib.name=name;sib.occSeq=occSeq;sib.type=type;sib.start=start;if(endChanged){_fitExtensions(sib,end);sib.end=end;}else if(!(sib.extensions&&sib.extensions.length))sib.end=end;sib.note=note;sib.hidden=hidden;sib.domestic=domestic;_gwApply(sib);
        if(batchId)sib.batchId=batchId;
        _touch(sib);
        keepIds.push(sib.projectId);
      }
    });
    projIds.forEach(function(pid){
      if(keepIds.indexOf(pid)>=0)return;
      var rec={id:genId('s',S.schedules),projectId:pid,task:task,name:name,occSeq:occSeq,type:type,start:start,end:end,note:note,hidden:hidden,domestic:domestic};
      // 프로젝트명·사이트를 바꿔 새 기록이 되어도 연장 기록과 연결 문서는 이어받는다
      if(exBefore.gwDocs){rec.gwFirst=exBefore.gwFirst;rec.gwChanges=exBefore.gwChanges;rec.gwDone=exBefore.gwDone;rec.gwDocs=exBefore.gwDocs.slice();}
      _gwApply(rec);
      if(exBefore.extensions&&exBefore.extensions.length){
        rec.origEnd=exBefore.origEnd;rec.extensions=deepCopy(exBefore.extensions);rec.end=exBefore.end;
        if(endChanged){_fitExtensions(rec,end);rec.end=end;}
      }
      if(batchId)rec.batchId=batchId;
      S.schedules.push(_touch(rec));
    });
    siblings.forEach(function(sib){
      if(projIds.indexOf(sib.projectId)<0){
        S.schedules=S.schedules.filter(function(s){return s.id!==sib.id;});
        _markDeletedSc(sib.id);
      }
    });
  } else {
    var newBatchId=projIds.length>1?genId('sb'):null;
    projIds.forEach(function(pid){
      var rec={id:genId('s',S.schedules),projectId:pid,task:task,name:name,occSeq:occSeq,type:type,start:start,end:end,note:note,hidden:hidden,domestic:domestic};_gwApply(rec);
      if(newBatchId)rec.batchId=newBatchId;
      S.schedules.push(_touch(rec));
    });
  }
  saveData();cm();renderAll();
}
function delSc(id){if(!confirm('이 출장 일정을 삭제할까요?'))return;S.schedules=S.schedules.filter(function(s){return s.id!==id;});_markDeletedSc(id);saveData();cm();renderAll();}

/* 여러 프로젝트를 함께 간 출장(batchId)은 연장 결과를 모든 기록에 똑같이 반영한다 */
function _syncExtensionSiblings(sc){
  _scheduleSiblings(sc).forEach(function(s){
    if(s.id===sc.id) return;
    s.end=sc.end;
    if(sc.extensions&&sc.extensions.length){ s.extensions=deepCopy(sc.extensions); s.origEnd=sc.origEnd; }
    else { delete s.extensions; delete s.origEnd; }
    _touch(s);
  });
}

// 현장 연장 등록 (최대 2회) — 진행 중인 이 출장(회차) 자체를 이어서 더 머무는 경우만 다룬다.
// 최초 계획 복귀일(origEnd)은 보존하고, 실제 복귀일(end)만 갱신한다.
function addExtension(scheduleId){
  var endInp=document.getElementById('f_extEnd');
  var noteInp=document.getElementById('f_extNote');
  if(!endInp) return;
  var newEnd=endInp.value.trim();
  var note=noteInp?noteInp.value.trim():'';
  var dateRe=/^\d{4}-\d{2}-\d{2}$/;
  if(!dateRe.test(newEnd)){alert('연장 복귀일 형식이 올바르지 않아요.\n예: 2026-04-15');return;}
  var sc=S.schedules.find(function(s){return s.id===scheduleId;});
  if(!sc) return;
  if(newEnd<=sc.end){alert('연장 복귀일은 현재 복귀일('+sc.end+')보다 이후여야 합니다.');return;}
  if(!sc.extensions) sc.extensions=[];
  if(sc.extensions.length>=2){alert('최대 2회까지만 연장할 수 있습니다.');return;}
  if(sc.origEnd===undefined) sc.origEnd=sc.end;
  sc.extensions.push({seq:sc.extensions.length+1,end:newEnd,note:note});
  sc.end=newEnd;
  _touch(sc);
  _syncExtensionSiblings(sc);
  saveData();
  showSM(sc);
  renderAll();
}
function startEditExtension(scheduleId,seq){
  _editExtSeq=seq;
  var sc=S.schedules.find(function(s){return s.id===scheduleId;});
  if(sc) showSM(sc);
}
function cancelEditExtension(scheduleId){
  _editExtSeq=null;
  var sc=S.schedules.find(function(s){return s.id===scheduleId;});
  if(sc) showSM(sc);
}
function saveEditExtension(scheduleId,seq){
  var endInp=document.getElementById('f_extEditEnd_'+seq);
  var noteInp=document.getElementById('f_extEditNote_'+seq);
  if(!endInp) return;
  var newEnd=endInp.value.trim();
  var note=noteInp?noteInp.value.trim():'';
  var dateRe=/^\d{4}-\d{2}-\d{2}$/;
  if(!dateRe.test(newEnd)){alert('연장 복귀일 형식이 올바르지 않아요.\n예: 2026-04-15');return;}
  var sc=S.schedules.find(function(s){return s.id===scheduleId;});
  if(!sc||!sc.extensions) return;
  var idx=sc.extensions.findIndex(function(e){return e.seq===seq;});
  if(idx<0) return;
  var prevEnd=idx===0?(sc.origEnd||sc.end):sc.extensions[idx-1].end;
  var nextExt=sc.extensions[idx+1];
  if(newEnd<=prevEnd){alert('연장 복귀일은 이전 단계 복귀일('+prevEnd+')보다 이후여야 합니다.');return;}
  if(nextExt&&newEnd>=nextExt.end){alert('연장 복귀일은 다음 연장 복귀일('+nextExt.end+')보다 이전이어야 합니다.');return;}
  sc.extensions[idx].end=newEnd;
  sc.extensions[idx].note=note;
  if(idx===sc.extensions.length-1) sc.end=newEnd; // 마지막 연장이면 실제 복귀일도 갱신
  _touch(sc);
  _syncExtensionSiblings(sc);
  saveData();
  _editExtSeq=null;
  showSM(sc);
  renderAll();
}
function deleteExtension(scheduleId,seq){
  if(!confirm(seq+'차 연장 기록을 삭제할까요?\n이후 회차가 있다면 번호가 당겨집니다.'))return;
  var sc=S.schedules.find(function(s){return s.id===scheduleId;});
  if(!sc||!sc.extensions) return;
  sc.extensions=sc.extensions.filter(function(e){return e.seq!==seq;});
  sc.extensions.forEach(function(e,i){e.seq=i+1;});
  if(sc.extensions.length){
    sc.end=sc.extensions[sc.extensions.length-1].end;
  } else {
    sc.end=sc.origEnd;
    delete sc.origEnd;
  }
  _touch(sc);
  _syncExtensionSiblings(sc);
  saveData();
  _editExtSeq=null;
  showSM(sc);
  renderAll();
}

/* ── 사이트 관리 모달 (좌우 분할) ── */
function showSiteM(){
  mw('<div class="mtit">사이트 관리</div>'
    +'<div class="sitemgr">'
    +'<div class="sitemgr-l">'
    +'<div class="smtit">그룹 관리 (간트차트 고객사 분류)</div><div id="grpListRows"></div>'
    +'<div style="display:flex;gap:5px;margin:6px 0 12px"><input type="text" id="ns_grp" placeholder="그룹명" style="flex:1"><button class="btn sm pri" onclick="addGroup()">추가</button></div>'
    +'<div class="smtit">그룹 & 사이트</div><div id="grpSiteRows"></div>'
    +'<div style="margin-top:10px;padding-top:8px;border-top:1px solid #2a2a34">'
    +'<div style="font-size:10px;color:#666;margin-bottom:5px">새 사이트 추가</div>'
    +'<div style="display:flex;gap:5px;margin-bottom:4px"><input type="text" id="ns_n" placeholder="사이트명" style="flex:1"><input type="color" id="ns_c" value="#1558a0" style="width:30px;padding:1px;border:1px solid #3a3a44;border-radius:4px;background:#1e1e26"></div>'
    +'<div style="display:flex;gap:5px"><select id="ns_grpsel" style="flex:1">'+S.groups.map(function(g){return '<option value="'+_esc(g.id)+'">'+_esc(g.name)+'</option>';}).join('')+'</select><button class="btn sm pri" onclick="addSite()">추가</button></div>'
    +'</div></div>'
    +'</div>'
    +'<div class="mfoot"><button class="btn sm" onclick="cm()">닫기</button></div>',true);
  buildGrpListRows();buildGrpSiteRows();
}

function buildGrpListRows(){
  var el=document.getElementById('grpListRows');if(!el)return;el.innerHTML='';
  if(!S.groups.length){
    var empty=document.createElement('div');
    empty.style.cssText='font-size:10px;color:#555;padding:2px 8px 4px';
    empty.textContent='(그룹 없음)';
    el.appendChild(empty);
    return;
  }
  S.groups.forEach(function(g){
    var row=document.createElement('div');row.className='mrow';
    var ni=document.createElement('input');ni.type='text';ni.value=g.name;
    ni.style.cssText='flex:1;min-width:80px;font-size:11px';
    ni.onchange=(function(gid){return function(){updGN(gid,this.value);};})(g.id);
    var btnD=document.createElement('button');btnD.className='btn sm red';btnD.textContent='삭제';
    btnD.onclick=(function(gid){return function(){delGroup(gid);};})(g.id);
    [ni,btnD].forEach(function(el2){row.appendChild(el2);});
    el.appendChild(row);
  });
}

// 국가/세부지역이 분리되기 전 데이터 이전: country가 없고 region만 있던 사이트는
// 그 region 값이 사실 "국가"였으므로 country로 옮기고 region은 비움 (한 번만 실행되면 됨)
function _migrateSiteCountry(){
  var changed=false;
  S.sites.forEach(function(s){
    if(!s.country&&s.region){ s.country=s.region; s.region=''; _touch(s); changed=true; }
  });
  if(changed) saveData();
}

function buildGrpSiteRows(){
  _migrateSiteCountry();
  var el=document.getElementById('grpSiteRows');if(!el)return;el.innerHTML='';
  var countryOpts=getAllRegionOptions();
  // 기본 국가 목록에 없는 국가(예: 오스트리아, 미국처럼 "직접 입력"으로 만든 국가)도 구역을 만들어야 한다 —
  // 예전에는 기본 목록(BASE_REGIONS)만 구역으로 그려서 그런 국가의 사이트가 이 창에서 통째로 안 보이고 삭제도 못 했다.
  // 순서: 기본 국가 → 직접 입력한 국가 → 기타
  var COUNTRY_SECTIONS=countryOpts.filter(function(c){return c!=='기타';}).concat(['기타']).map(function(r){return {key:r,label:r};});

  COUNTRY_SECTIONS.forEach(function(sec){
    var secSites=S.sites.filter(function(s){return (s.country||'기타')===sec.key;});

    // 섹션 헤더
    var hdr=document.createElement('div');
    hdr.className='sm-country-hdr';
    hdr.textContent=sec.label;
    el.appendChild(hdr);

    if(!secSites.length){
      var empty=document.createElement('div');
      empty.style.cssText='font-size:10px;color:#555;padding:2px 8px 4px';
      empty.textContent='(사이트 없음)';
      el.appendChild(empty);
      return;
    }

    secSites.forEach(function(site){
      var row=document.createElement('div');row.className='mrow';row.style.paddingLeft='8px';
      var ic=document.createElement('input');ic.type='color';ic.value=site.color;
      ic.style.cssText='width:22px;height:22px;padding:0;border:none;background:none;cursor:pointer;flex-shrink:0';
      ic.onchange=(function(sid){return function(){updSC(sid,this.value);};})(site.id);
      var iname=document.createElement('input');iname.type='text';iname.value=site.name;
      iname.style.cssText='flex:1;min-width:60px;font-size:11px';
      iname.onchange=(function(sid){return function(){updSN(sid,this.value);};})(site.id);
      // 간트 그룹 선택 (고객사별 간트차트 왼쪽 패널 분류)
      var gsel=document.createElement('select');
      gsel.title='간트차트 고객사 그룹';
      gsel.style.cssText='font-size:10px;padding:2px 3px;width:100px;color:#ccc';
      if(_ganttGroupId(site)==='_none'){var o0=document.createElement('option');o0.value='_none';o0.textContent='미분류';o0.selected=true;gsel.appendChild(o0);}
      S.groups.forEach(function(g){var o=document.createElement('option');o.value=g.id;o.textContent=g.name;if((site.groupId||'_none')===g.id)o.selected=true;gsel.appendChild(o);});
      gsel.onchange=(function(sid){return function(){moveSiteGroup(sid,this.value);};})(site.id);

      // 지역 선택 (국가+세부지역을 드롭다운 하나로 통합 — 국가는 optgroup으로 묶어서 표시)
      var rsel=document.createElement('select');
      rsel.title='지역 (국가/세부 지역)';
      rsel.style.cssText='font-size:10px;padding:2px 3px;width:130px;color:#ccc';
      var curCountry=site.country||'기타';
      var curCity=site.region||'';
      var etcOpt=document.createElement('option');
      etcOpt.value='__etc__';etcOpt.textContent='기타/미지정';
      if(!curCity && curCountry==='기타') etcOpt.selected=true;
      rsel.appendChild(etcOpt);
      countryOpts.filter(function(c){return c!=='기타';}).forEach(function(country){
        var cities=getRegionOptionsForCountry(country);
        if(!cities.length) return; // 등록된 세부 지역이 없는 국가는 생략
        var og=document.createElement('optgroup');og.label=country;
        cities.forEach(function(city){
          var o=document.createElement('option');
          o.value=encodeURIComponent(country)+'|'+encodeURIComponent(city);
          o.textContent=city;
          if(curCountry===country&&curCity===city) o.selected=true;
          og.appendChild(o);
        });
        rsel.appendChild(og);
      });
      if(curCity){ var rEditOpt=document.createElement('option');rEditOpt.value='__edit__';rEditOpt.textContent='✎ '+curCity+' 이름 수정...';rsel.appendChild(rEditOpt); }
      var rNewOpt=document.createElement('option');rNewOpt.value='__new__';rNewOpt.textContent='+ 직접 입력...';rsel.appendChild(rNewOpt);
      rsel.onchange=(function(sid){return function(){
        var v=this.value;
        if(v==='__etc__'){
          updSiteCountry(sid,'기타');
          updSiteRegion(sid,'');
        } else if(v==='__edit__'){
          renameSiteRegion(sid);
          return;
        } else if(v==='__new__'){
          var country=prompt('국가명을 입력하세요 (예: 필리핀)');
          country=country?country.trim():'';
          if(!country){buildGrpSiteRows();return;}
          var city=prompt('세부 지역(도시)명을 입력하세요 (없으면 빈 칸으로 두세요)');
          city=city?city.trim():'';
          updSiteCountry(sid,country);
          if(city) updSiteRegion(sid,city);
        } else {
          var parts=v.split('|');
          var country=decodeURIComponent(parts[0]), city=decodeURIComponent(parts[1]);
          updSiteCountry(sid,country);
          updSiteRegion(sid,city);
        }
        buildGrpSiteRows();
      };})(site.id);

      var btnD=document.createElement('button');btnD.className='btn sm red';btnD.textContent='삭제';
      btnD.onclick=(function(sid){return function(){delSite(sid);};})(site.id);
      [ic,iname,gsel,rsel,btnD].forEach(function(el2){row.appendChild(el2);});
      el.appendChild(row);
    });
  });
}

/* 그룹 CRUD */
function addGroup(){
  var name=document.getElementById('ns_grp').value.trim();if(!name){alert('그룹명을 입력하세요.');return;}
  S.groups.push(_touch({id:genId('g',S.groups),name:name}));
  saveData();showSiteM();renderAll();
}
function delGroup(id){
  if(!confirm('그룹을 삭제하면 소속 사이트가 미분류됩니다. 계속할까요?'))return;
  S.sites.forEach(function(s){if(s.groupId===id){s.groupId='_none';_touch(s);}});
  S.groups=S.groups.filter(function(g){return g.id!==id;});
  _markDeleted('groups',id);
  saveData();showSiteM();renderAll();
}
function updGN(id,v){var g=S.groups.find(function(g){return g.id===id;});if(g){g.name=v.trim();_touch(g);saveData();renderSidebar();buildGrpSiteRows();}}
function moveSiteGroup(sid,gid){var s=S.sites.find(function(s){return s.id===sid;});if(s){s.groupId=gid;_touch(s);saveData();buildGrpSiteRows();renderSidebar();renderGantt();}}

/* 사이트 CRUD */
// 세부 지역(도시) 이름 수정 — 목록에서 고르는 값이라 별도 입력창이 없으면 오타를 고칠 수 없었다.
// 같은 국가에서 같은 이름을 쓰는 다른 사이트가 있으면 함께 바꿀지 묻는다
function renameSiteRegion(sid){
  var site=S.sites.find(function(s){return s.id===sid;}); if(!site||!site.region){buildGrpSiteRows();return;}
  var oldName=site.region;
  var nv=prompt('세부 지역 이름을 수정하세요',oldName);
  nv=nv?nv.trim():'';
  if(!nv||nv===oldName){buildGrpSiteRows();return;}
  var others=S.sites.filter(function(s){return s.id!==sid&&(s.country||'기타')===(site.country||'기타')&&s.region===oldName;});
  var targets=[site];
  if(others.length&&confirm('같은 국가에서 "'+oldName+'"을(를) 쓰는 다른 사이트 '+others.length+'곳('+others.map(function(s){return s.name;}).join(', ')+')도 "'+nv+'"(으)로 함께 바꿀까요?\n[취소]를 누르면 이 사이트만 바뀝니다.')) targets=targets.concat(others);
  targets.forEach(function(s){ s.region=nv; _touch(s); });
  saveData(); buildGrpSiteRows(); renderSidebar(); renderGantt();
}
function updSN(id,v){var s=S.sites.find(function(s){return s.id===id;});if(s){s.name=v.trim();_touch(s);saveData();renderSidebar();renderGantt();}}
function updSC(id,v){var s=S.sites.find(function(s){return s.id===id;});if(s){s.color=v;_touch(s);saveData();renderSidebar();renderGantt();}}
function updSiteRegion(id,v){var s=S.sites.find(function(s){return s.id===id;});if(s){s.region=v;_touch(s);saveData();}}
function updSiteCountry(id,v){var s=S.sites.find(function(s){return s.id===id;});if(s&&s.country!==v){s.country=v;s.region='';_touch(s);saveData();}}
function addSite(){
  var name=document.getElementById('ns_n').value.trim(),color=document.getElementById('ns_c').value;
  var gid=document.getElementById('ns_grpsel').value;
  if(!name){alert('사이트 이름을 입력하세요.');return;}
  var baseId=name.replace(/[^a-zA-Z0-9가-힣]/g,'_').replace(/_+/g,'_').replace(/^_|_$/g,'')||'site';
  var newId=baseId,n=2;while(S.sites.find(function(s){return s.id===newId;}))newId=baseId+'_'+n++;
  S.sites.push(_touch({id:newId,name:name,color:color,groupId:gid}));
  saveData();showSiteM();renderAll();
}
function delSite(id){
  if(!confirm('사이트와 관련 항목을 모두 삭제합니까?'))return;
  var pids=S.projects.filter(function(p){return p.siteId===id;}).map(function(p){return p.id;});
  // 연쇄 삭제 대상 전부 tombstone 마킹 (다른 PC에서 부활 방지)
  pids.forEach(function(pid){_markDeleted('projects',pid);});
  S.schedules.forEach(function(s){if(pids.indexOf(s.projectId)>=0)_markDeleted('schedules',s.id);});
  S.events.forEach(function(e){if(pids.indexOf(e.projectId)>=0)_markDeleted('events',e.id);});
  (S.equipProjects||[]).forEach(function(p){if(p.siteId===id)_markDeleted('equipProjects',p.id);});
  (S.equipUnits||[]).forEach(function(u){if(u.siteId===id)_markDeleted('equipUnits',u.id);});
  _markDeleted('sites',id);
  S.projects=S.projects.filter(function(p){return p.siteId!==id;});
  S.schedules=S.schedules.filter(function(s){return pids.indexOf(s.projectId)<0;});
  S.events=S.events.filter(function(e){return pids.indexOf(e.projectId)<0;});
  S.sites=S.sites.filter(function(s){return s.id!==id;});
  // 설비 데이터도 함께 정리
  S.equipSiteOrder=(S.equipSiteOrder||[]).filter(function(sid){return sid!==id;});
  S.equipProjects=(S.equipProjects||[]).filter(function(p){return p.siteId!==id;});
  S.equipUnits=(S.equipUnits||[]).filter(function(u){return u.siteId!==id;});
  saveData();showSiteM();renderAll();
}

/* 프로젝트 생성 — 출장 등록 시 입력한 이름으로 사이트별 자동 생성/재사용 (_resolveProjIds에서 사용) */
function _createProjectId(name){
  var baseId=name.replace(/[^a-zA-Z0-9가-힣]/g,'_').replace(/_+/g,'_').replace(/^_|_$/g,'')||'pjt';
  // 예전에 삭제(tombstone)된 프로젝트와 같은 id를 다시 쓰면, 다음 동기화 때 _purgeTombstoned()가
  // 방금 새로 만든 프로젝트를 "예전에 지운 것"으로 착각해서 통째로 지워버린다 — 반드시 피해야 한다.
  var newId=baseId,n=2;
  while(S.projects.find(function(p){return p.id===newId;})||_isDeleted('projects',newId))newId=baseId+'_'+n++;
  return newId;
}
