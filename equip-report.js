/* ════════════════════════════════════════════════════════════════
   HQ 설비 셋업 — 외주 협력 업체용 보고 엑셀 (2026-12-07 사용자 요청)
   · 협력 업체 엔지니어는 이 사이트에 접근할 수 없으므로, 호기마다 "보고용 엑셀"을 내려받아 전달 →
     업체가 진행 현황(항목별 완료일·특이사항)과 일일 업무보고를 적어 보내면 →
     BU2 직원이 이 탭의 [보고 엑셀 업로드]로 올려 사이트에 반영한다.
   · 한 사람이 여러 호기를 맡으면 호기를 여러 개 골라 한 파일로 받는다(2026-12-07 추가).
   · 엑셀 구조: [작성 안내] [호기별 진행현황 시트] [일일업무보고(전 호기 공용, 「호기」 칸으로 구분)] + 숨김 시트 [_meta](호기 목록·내려받을 때의 값)
   · 반영 규칙: 내려받을 때(기준값)와 달라진 칸만 반영한다 → 그 사이 사이트에서 다른 사람이 고친 값을 덮어쓰지 않는다.
     (다시 올려도 같은 일일보고가 중복으로 쌓이지 않는다)
   · 일일보고는 호기 레코드의 dailyReports 배열에 저장된다(별도 서버 변경 없음).
════════════════════════════════════════════════════════════════ */
var _EQR_MAGIC='BU2-HQ-SETUP-REPORT';
var _EQR_VER=2;       // 2: 여러 호기를 한 파일에 담는 형식(1은 한 호기 전용 — 올려도 읽힌다)
var _EQR_HEAD_ROW=9;       // 진행현황 시트의 표 머리글 행 (항목은 다음 행부터)
var _EQR_MAXLEN=2000;      // 보고 한 칸 최대 글자 수
var _EQR_MAX_REPORTS=800;  // 호기당 일일보고 최대 개수
var _EQR_BLANK_ROWS=60;    // 일일업무보고 시트에 미리 비워 두는 입력 행 수

/* ── 공통 ── */
function _eqrUnit(unitId){ return S.equipUnits.find(function(u){return u.id===unitId;}); }
function _eqrDone(c){ return !!(c&&!c.na&&(parseFloat(c.percent)||0)>=100); }
function _eqrItemsFor(unit){
  return _sortedEquipItemsGrouped().filter(function(i){
    if(i.id==='ei21') return false;                 // 양산시작은 화면에서도 쓰지 않는 항목
    if(i.hidden) return false;                      // 화면에서 숨긴 항목은 보고 엑셀에도 넣지 않는다(2026-12-18)
    var c=(unit.cells||{})[i.id]; if(c&&c.na) return false;   // 해당 없음 항목
    if(i.id===_EQ_AGING_ID&&!_eqCellOf(unit,i.id)) return false;   // 에이징 적용 전 출하 설비
    var s=i.siteIds;
    return !s||s.length===0||s.indexOf(unit.siteId)>=0;
  });
}
function _eqrLocLabel(unit){
  var k=_eqLocKeyOf(unit.autoLoc); var l=_EQ_LOCS.find(function(x){return x.key===k;});
  return l?l.label:(unit.autoLoc||'');
}
function _eqrSerial(unit){
  var mp=(S.masterProjects||[]).find(function(m){return m.id===unit.mpId;});
  return mp?(mp.serial||''):'';
}
function _eqrUnitTitle(unit){
  var site=_eqSite(unit.siteId);
  return [unit.autoCustomer||(site?site.name:''),unit.lineName||'',unit.unitName||''].filter(Boolean).join(' · ');
}
function _eqrToday(){ return _eqLocalToday(); }
function _eqrCap(s){ s=String(s==null?'':s).replace(/\r\n/g,'\n').trim(); return s.length>_EQR_MAXLEN?s.slice(0,_EQR_MAXLEN):s; }
function _eqrSortedReports(unit,desc){
  var arr=(unit.dailyReports||[]).slice();
  arr.sort(function(a,b){
    var c=String(a.date||'').localeCompare(String(b.date||''))||((a.at||0)-(b.at||0));
    return desc?-c:c;
  });
  return arr;
}
function _eqrReportKey(r){
  return [r.date||'',(r.author||'').replace(/\s+/g,''),(r.work||'').replace(/\s+/g,'').slice(0,200)].join('|');
}
function _eqrDateOf(d){ return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0'); }

/* ── 엑셀 칸 읽기 ── */
function _eqrCellText(cell){
  var v=cell?cell.value:null;
  if(v==null) return '';
  if(typeof v==='object'){
    if(v instanceof Date) return _eqrDateOf(v);
    if(v.richText) return v.richText.map(function(t){return t.text;}).join('');
    if(v.result!=null&&typeof v.result!=='object') return String(v.result);
    if(v.text!=null) return String(v.text);
    return '';
  }
  return String(v);
}
// 날짜 해석: {blank:true} | {ok:true,val:'YYYY-MM-DD'} | {err:true}
function _eqrParseDate(cell){
  var v=cell?cell.value:null;
  if(v&&typeof v==='object'&&!(v instanceof Date)&&v.result!=null) v=v.result;
  if(v==null||(typeof v==='string'&&!v.trim())) return {blank:true};
  if(v instanceof Date&&!isNaN(v)) return {ok:true,val:_eqrDateOf(v)};
  if(typeof v==='number'){
    if(v>20000&&v<80000) return {ok:true,val:_eqrDateOf(new Date(Math.round((v-25569)*86400000)))};
    return {err:true};
  }
  var s=_eqrCellText(cell).trim(), m;
  if((m=/^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/.exec(s))||(m=/^(\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})$/.exec(s))){
    var y=+m[1]; if(y<100) y+=2000;
    var mo=+m[2], d=+m[3];
    if(mo>=1&&mo<=12&&d>=1&&d<=31&&y>=2020&&y<=2100){
      return {ok:true,val:y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0')};
    }
  }
  return {err:true,raw:s};
}

/* ═══════════ 1) 보고용 엑셀 내려받기 (한 호기 또는 여러 호기를 한 파일로) ═══════════ */
var _EQR_MAX_UNITS=40;     // 한 파일에 담을 수 있는 최대 호기 수
function eqrDownloadUnit(unitId){ eqrDownloadUnits([unitId]); }
function eqrDownloadUnits(ids){
  var units=[]; (ids||[]).forEach(function(id){ var u=_eqrUnit(id); if(u&&units.indexOf(u)<0) units.push(u); });
  if(!units.length){ alert('호기를 선택해 주세요.'); return; }
  if(units.length>_EQR_MAX_UNITS){ alert('한 파일에는 최대 '+_EQR_MAX_UNITS+'개 호기까지 담을 수 있습니다.'); return; }
  _ensureExcelJS(function(){ _eqrBuildAndSave(units); });
}
function _eqrXs(cell,o){
  o=o||{};
  cell.font={name:'맑은 고딕',size:o.size||10,bold:!!o.bold,color:{argb:o.fg||'FF222222'}};
  if(o.bg) cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:o.bg}};
  cell.alignment={vertical:o.v||'middle',horizontal:o.h||'left',wrapText:o.wrap!==false};
  if(!o.noBorder){
    var b={style:'thin',color:{argb:'FFB8BFCC'}};
    cell.border={top:b,bottom:b,left:b,right:b};
  }
}
var _EQR_INPUT='FFFFF7CC', _EQR_HEAD='FF1F3D63', _EQR_LOCK='FFF1F3F7';
// 호기마다 겹치지 않는 표시 이름(일일업무보고 「호기」 칸 목록에 쓴다)
function _eqrLabels(units){
  var used={};
  return units.map(function(u){
    var l=_eqrUnitTitle(u)||u.id, k=l, n=2;
    while(used[k]) k=l+' ('+(n++)+')';
    used[k]=true; return k;
  });
}
function _eqrSheetName(unit,i,total){
  if(total===1) return '진행현황';
  var nm=(i+1)+'. '+[unit.lineName||'',unit.unitName||''].filter(Boolean).join(' ');
  return nm.replace(/[\\\/?*\[\]:]/g,'').trim().slice(0,31);
}

/* 호기 한 대의 진행현황 시트 — base에 내려받을 때 값을 기록 */
function _eqrAddProgressSheet(wb,unit,sheetName,baseUnit){
  var items=_eqrItemsFor(unit);
  var ws=wb.addWorksheet(sheetName);
  ws.columns=[{width:14},{width:34},{width:16},{width:12},{width:62},{width:12,hidden:true}];
  ws.mergeCells('A1:E1');
  ws.getCell('A1').value='HQ 설비 셋업 진행 현황 — 노란 칸(완료일·특이사항)만 입력하세요';
  _eqrXs(ws.getCell('A1'),{size:13,bold:true,bg:_EQR_HEAD,fg:'FFFFFFFF',noBorder:true,h:'left'});
  ws.getRow(1).height=28;
  ws.getCell('F1').value=unit.id;      // 숨김 열: 이 시트가 어느 호기인지(시트 이름을 바꿔도 찾을 수 있게)
  var info=[['고객사',unit.autoCustomer||(_eqSite(unit.siteId)||{}).name||''],['설비명',unit.lineName||''],['호기',unit.unitName||''],
    ['시리얼',_eqrSerial(unit)],['셋업 위치',_eqrLocLabel(unit)]];
  info.forEach(function(p,i){
    var r=i+2; ws.mergeCells('B'+r+':E'+r);
    ws.getCell('A'+r).value=p[0]; _eqrXs(ws.getCell('A'+r),{bold:true,bg:_EQR_LOCK});
    ws.getCell('B'+r).value=p[1]; _eqrXs(ws.getCell('B'+r),{bg:_EQR_LOCK});
  });
  var first=_EQR_HEAD_ROW+1, last=_EQR_HEAD_ROW+items.length;
  ws.getCell('A7').value='진행률'; _eqrXs(ws.getCell('A7'),{bold:true,bg:_EQR_LOCK});
  ws.mergeCells('B7:E7');
  var doneN=items.filter(function(it){return _eqrDone((unit.cells||{})[it.id]);}).length;
  ws.getCell('B7').value={formula:'IF(ROWS(D'+first+':D'+last+')=0,0,COUNTIF(D'+first+':D'+last+',"완료")/ROWS(D'+first+':D'+last+'))',result:items.length?doneN/items.length:0};
  var agIdx=items.map(function(it){return it.id;}).indexOf(_EQ_AGING_ID), agS=last+2, agE=last+3;
  ws.getCell('B7').numFmt='0%'; _eqrXs(ws.getCell('B7'),{bold:true,bg:_EQR_LOCK,h:'left'});
  ws.mergeCells('A8:E8');
  ws.getCell('A8').value='완료일을 입력하면 상태가 「완료」로 바뀌고 진행률이 자동 계산됩니다. 항목 순서·이름은 바꾸지 마세요.';
  _eqrXs(ws.getCell('A8'),{noBorder:true,fg:'FF6B7280',size:9});
  ['No','셋업 항목','완료일','상태','특이사항'].forEach(function(h,i){
    var c=ws.getRow(_EQR_HEAD_ROW).getCell(i+1); c.value=h; _eqrXs(c,{bold:true,bg:_EQR_HEAD,fg:'FFFFFFFF',h:'center'});
  });
  ws.getRow(_EQR_HEAD_ROW).getCell(6).value='_id';
  ws.getRow(_EQR_HEAD_ROW).height=24;
  items.forEach(function(it,i){
    var r=_EQR_HEAD_ROW+1+i, row=ws.getRow(r);
    var c=(unit.cells||{})[it.id], ok=_eqrDone(c);
    row.getCell(1).value=i+1; _eqrXs(row.getCell(1),{bg:_EQR_LOCK,h:'center'});
    row.getCell(2).value=it.name; _eqrXs(row.getCell(2),{bg:_EQR_LOCK});
    var dc=row.getCell(3);
    var m=ok&&c.doneDate?/^(\d{4})-(\d{2})-(\d{2})/.exec(c.doneDate):null;
    if(m) dc.value=new Date(Date.UTC(+m[1],+m[2]-1,+m[3])); else if(ok) dc.value=null;
    dc.numFmt='yyyy-mm-dd'; _eqrXs(dc,{bg:_EQR_INPUT,h:'center'});
    dc.dataValidation={type:'date',operator:'greaterThan',formulae:[new Date(Date.UTC(2020,0,1))],allowBlank:true,
      showInputMessage:true,promptTitle:'완료일',prompt:'작업을 마쳤으면 날짜를 입력하세요. (예: 2026-12-07) 미완료는 비워 둡니다.',
      showErrorMessage:true,errorStyle:'stop',errorTitle:'날짜만 입력',error:'완료일을 날짜로 입력해 주세요 (예: 2026-12-07).'};
    row.getCell(4).value={formula:'IF(C'+r+'<>"","완료","미완료")',result:(ok&&m)?'완료':'미완료'};
    _eqrXs(row.getCell(4),{bg:_EQR_LOCK,h:'center'});
    var nc=row.getCell(5); nc.value=c&&c.note?String(c.note):''; _eqrXs(nc,{bg:_EQR_INPUT,v:'top'});
    row.getCell(6).value=it.id;
    baseUnit.cells[it.id]={d:(ok&&m)?c.doneDate.slice(0,10):'',n:c&&c.note?_eqrCap(c.note):''};
    row.height=Math.max(20,(c&&c.note)?Math.min(15*Math.ceil(String(c.note).length/50),150):20);
    if(it.id===_EQ_AGING_ID){
      // 에이징은 표 아래 시작일·종료일로 판정한다 — 이 행의 완료일·상태는 수식
      var n=_eqAgingDays(c), s='C'+agS, e='C'+agE;
      dc.value={formula:'IF(AND('+s+'<>"",'+e+'<>""),IF('+e+'-'+s+'>='+_EQ_AGING_DAYS+','+e+',""),"")',result:(ok&&m)?dc.value:''};
      dc.dataValidation=null; _eqrXs(dc,{bg:_EQR_LOCK,h:'center'});
      row.getCell(4).value={formula:'IF(C'+r+'<>"","완료",IF(AND('+s+'<>"",'+e+'<>""),"미달 ("&('+e+'-'+s+')&"일 진행)","미완료"))',
        result:(ok&&m)?'완료':(n===null?'미완료':'미달 ('+n+'일 진행)')};
      baseUnit.cells[it.id].as=(c&&c.agStart)||''; baseUnit.cells[it.id].ae=(c&&c.agEnd)||'';
    }
  });
  if(agIdx>=0){
    var ac=(unit.cells||{})[_EQ_AGING_ID]||{};
    [[agS,'에이징 시작일',ac.agStart,'__agStart'],[agE,'에이징 종료일',ac.agEnd,'__agEnd']].forEach(function(p){
      ws.mergeCells('A'+p[0]+':B'+p[0]);
      ws.getCell('A'+p[0]).value=p[1]; _eqrXs(ws.getCell('A'+p[0]),{bold:true,bg:_EQR_LOCK});
      var cell=ws.getCell('C'+p[0]), mm=/^(\d{4})-(\d{2})-(\d{2})/.exec(p[2]||'');
      if(mm) cell.value=new Date(Date.UTC(+mm[1],+mm[2]-1,+mm[3]));
      cell.numFmt='yyyy-mm-dd'; _eqrXs(cell,{bg:_EQR_INPUT,h:'center'});
      cell.dataValidation={type:'date',operator:'greaterThan',formulae:[new Date(Date.UTC(2020,0,1))],allowBlank:true,
        showErrorMessage:true,errorStyle:'stop',errorTitle:'날짜만 입력',error:'날짜로 입력해 주세요 (예: 2026-12-07).'};
      ws.getCell('F'+p[0]).value=p[3];
    });
    ws.mergeCells('D'+agS+':E'+agE);
    ws.getCell('D'+agS).value='Full Run Test를 마친 뒤 1주일 에이징 기간을 입력하세요. 종료일 − 시작일이 '+_EQ_AGING_DAYS+'일 이상이면 위 「1주일 에이징」 항목이 완료가 됩니다.';
    _eqrXs(ws.getCell('D'+agS),{wrap:true,v:'top',fg:'FF6B7280',size:9});
  }
  ws.addConditionalFormatting({ref:'C'+first+':D'+last,rules:[{type:'expression',priority:1,formulae:['LEN($C'+first+')>0'],
    style:{font:{color:{argb:'FF1B7A43'},bold:true},fill:{type:'pattern',pattern:'solid',bgColor:{argb:'FFD9F2E3'}}}}]});
  ws.views=[{state:'frozen',ySplit:_EQR_HEAD_ROW}];
}

/* 모든 호기가 함께 쓰는 일일업무보고 시트 — 맨 왼쪽 「호기」 칸으로 어느 호기의 보고인지 구분 */
function _eqrAddReportsSheet(wb,units,labels,base){
  var dr=wb.addWorksheet('일일업무보고');
  dr.columns=[{width:28},{width:13},{width:14},{width:16},{width:10},{width:60},{width:42},{width:42},{width:12,hidden:true}];
  ['호기','일자','작성자','소속(업체)','투입 인원','작업 내용','이슈·요청사항','익일 계획','_id'].forEach(function(h,i){
    var c=dr.getRow(1).getCell(i+1); c.value=h; _eqrXs(c,{bold:true,bg:_EQR_HEAD,fg:'FFFFFFFF',h:'center'});
  });
  dr.getRow(1).height=24;
  dr.getCell('B1').note='하루에 한 줄씩 작성하세요. 호기와 일자는 필수입니다. (예: 2026-12-07)';
  var list=[];
  units.forEach(function(u,ui){ _eqrSortedReports(u,false).forEach(function(rp){ list.push({ui:ui,rp:rp}); }); });
  var RN=list.length+_EQR_BLANK_ROWS+20*(units.length-1);
  var listRef="'_meta'!$B$1:$B$"+units.length;
  for(var i=0;i<RN;i++){
    var rr=dr.getRow(i+2), it=list[i], rp=it&&it.rp;
    var vals=[units.length===1?labels[0]:null,null,'','',null,'','',''];
    var rid=null;
    if(rp){
      var mm=/^(\d{4})-(\d{2})-(\d{2})/.exec(rp.date||'');
      vals=[labels[it.ui],mm?new Date(Date.UTC(+mm[1],+mm[2]-1,+mm[3])):null,rp.author||'',rp.company||'',rp.headcount===''||rp.headcount==null?null:Number(rp.headcount),rp.work||'',rp.issue||'',rp.plan||''];
      rid=rp.id;
      base.u[units[it.ui].id].reports[rp.id]={d:rp.date||'',a:rp.author||'',c:rp.company||'',h:rp.headcount==null?'':String(rp.headcount),w:rp.work||'',i:rp.issue||'',p:rp.plan||''};
    }
    for(var k=0;k<8;k++){
      var cc=rr.getCell(k+1); cc.value=vals[k]; _eqrXs(cc,{bg:_EQR_INPUT,v:'top',h:(k===1||k===4)?'center':'left'});
      if(k===0) cc.dataValidation={type:'list',allowBlank:true,formulae:[listRef],showErrorMessage:true,errorStyle:'stop',errorTitle:'호기 선택',error:'목록에서 호기를 선택해 주세요.',
        showInputMessage:true,promptTitle:'호기',prompt:'이 보고가 해당하는 호기를 목록에서 선택하세요.'};
      if(k===1){ cc.numFmt='yyyy-mm-dd';
        cc.dataValidation={type:'date',operator:'greaterThan',formulae:[new Date(Date.UTC(2020,0,1))],allowBlank:true,showErrorMessage:true,errorStyle:'stop',errorTitle:'날짜만 입력',error:'일자를 날짜로 입력해 주세요 (예: 2026-12-07).'}; }
      if(k===4) cc.dataValidation={type:'whole',operator:'between',formulae:[0,99],allowBlank:true,showErrorMessage:true,errorStyle:'stop',errorTitle:'숫자만 입력',error:'투입 인원은 0~99 사이의 숫자로 입력해 주세요.'};
    }
    rr.getCell(9).value=rid;
    if(rp) rr.height=Math.max(20,Math.min(15*Math.ceil(Math.max(String(rp.work||'').length/55,String(rp.issue||'').length/38,String(rp.plan||'').length/38,1)),200));
  }
  dr.views=[{state:'frozen',ySplit:1,xSplit:1}];
}

function _eqrBuildAndSave(units){
  var wb=new ExcelJS.Workbook();
  wb.creator='BU2 일정 관리'; wb.created=new Date();
  var labels=_eqrLabels(units), multi=units.length>1;
  var base={u:{}};
  units.forEach(function(u){ base.u[u.id]={cells:{},reports:{}}; });

  /* ── 작성 안내 ── */
  var g=wb.addWorksheet('작성 안내');
  g.columns=[{width:4},{width:110}];
  g.getCell('B1').value='HQ 설비 셋업 진행 보고서 — 작성 안내';
  _eqrXs(g.getCell('B1'),{size:15,bold:true,noBorder:true,fg:'FF1F3D63'});
  var guide=[multi?('대상 설비 ('+units.length+'대):'):('대상 설비: '+labels[0])];
  if(multi) labels.forEach(function(l,i){ guide.push('    '+(i+1)+') '+l); });
  guide=guide.concat([
    '',
    '1. 노란색 칸만 입력해 주세요. (회색 칸은 수정하지 않습니다)',
    multi?'2. 호기마다 시트가 따로 있습니다. (시트 이름: 「번호. 설비명 호기」) 각 시트에서 작업을 마친 항목의 「완료일」을 날짜로 입력합니다. (예: 2026-12-07) 완료되지 않은 항목은 비워 둡니다.'
         :'2. [진행현황] 시트: 작업을 마친 항목의 「완료일」을 날짜로 입력합니다. (예: 2026-12-07) 완료되지 않은 항목은 비워 둡니다.',
    '    · 특이사항이 있으면 「특이사항」 칸에 적습니다. (예: 부품 입고 지연으로 일정 연기)',
    '    · 잘못 입력한 완료일을 지우면 미완료로 되돌아갑니다.',
    multi?'3. [일일업무보고] 시트: 모든 호기가 한 시트를 함께 씁니다. 하루에 한 줄씩, 호기별로 따로 작성하세요. 맨 왼쪽 「호기」 칸에서 해당 호기를 목록으로 선택하고, 「일자」는 필수입니다.'
         :'3. [일일업무보고] 시트: 하루에 한 줄씩 작성합니다. 「호기」와 「일자」는 필수입니다.',
    '    · 작성자·소속·투입 인원·작업 내용·이슈·익일 계획을 적습니다.',
    '    · 이미 올라와 있는 보고도 고쳐 쓸 수 있습니다. (고친 줄만 반영됩니다) 새 보고는 맨 아래 빈 줄에 추가하세요.',
    '4. 시트 이름, 항목(행) 순서, 숨겨진 열·시트는 바꾸거나 지우지 마세요. 파일이 반영되지 않을 수 있습니다.',
    '5. 금액·계약 조건 등 민감한 정보는 적지 마세요.',
    '6. 작성이 끝나면 파일을 그대로 인텍플러스 BU2 담당자에게 전달해 주세요. 담당자가 일정관리 사이트에 업로드하면'+(multi?' 모든 호기의 내용이 한 번에':'')+' 반영됩니다.',
    '',
    '파일 생성: '+_eqrToday()+' (이 날짜 기준의 사이트 값이 기준입니다. 이후 사이트에서 바뀐 값은 파일에서 고치지 않은 한 그대로 유지됩니다.)'
  ]);
  guide.forEach(function(t,i){
    var c=g.getCell(i+3,2); c.value=t; _eqrXs(c,{noBorder:true,wrap:true});
  });

  /* ── 호기별 진행현황 + 공용 일일업무보고 ── */
  units.forEach(function(u,i){ _eqrAddProgressSheet(wb,u,_eqrSheetName(u,i,units.length),base.u[u.id]); });
  _eqrAddReportsSheet(wb,units,labels,base);

  /* ── _meta (숨김): B열=호기 목록(일일업무보고 선택 목록), A열=파일 식별·기준값 ── */
  var mt=wb.addWorksheet('_meta'); mt.state='veryHidden';
  var raw=JSON.stringify(base), chunks=[];
  for(var p=0;p<raw.length;p+=30000) chunks.push(raw.slice(p,p+30000));
  mt.getCell('A1').value=_EQR_MAGIC; mt.getCell('A2').value=_EQR_VER;
  mt.getCell('A3').value=JSON.stringify(units.map(function(u,i){ return {id:u.id,label:labels[i]}; }));
  mt.getCell('A4').value=multi?(units.length+'개 호기: '+labels.join(' / ').slice(0,300)):labels[0];
  mt.getCell('A5').value=new Date().toISOString(); mt.getCell('A6').value=chunks.length;
  chunks.forEach(function(ch,i){ mt.getCell(7+i,1).value=ch; });
  labels.forEach(function(l,i){ mt.getCell(i+1,2).value=l; });

  wb.views=[{activeTab:1}];
  wb.xlsx.writeBuffer().then(function(buf){
    var blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    var url=URL.createObjectURL(blob), a=document.createElement('a');
    var nm;
    if(!multi){ var u0=units[0]; nm=['HQ셋업보고',u0.autoCustomer||'',u0.lineName||'',u0.unitName||'',_eqrToday().replace(/-/g,'')]; }
    else {
      var cust=[]; units.forEach(function(u){ var c=u.autoCustomer||(_eqSite(u.siteId)||{}).name||''; if(c&&cust.indexOf(c)<0) cust.push(c); });
      nm=['HQ셋업보고',cust.length>2?'여러고객사':cust.join('·'),units.length+'개호기',_eqrToday().replace(/-/g,'')];
    }
    nm=nm.filter(Boolean).join('_').replace(/[\\\/:*?"<>|\s]+/g,'_');
    a.href=url; a.download=nm+'.xlsx'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(url);},1500);
  });
}

/* ── 호기 선택 창 (여러 호기를 골라 한 파일로 내려받기) ── */
function eqrOpenPicker(preId){
  var groups=[], gmap={};
  S.equipUnits.forEach(function(u){
    if(_eqNotYet(u)&&u.id!==preId) return;   // 이관 전 호기는 목록에서 제외
    var g=(u.autoCustomer||(_eqSite(u.siteId)||{}).name||'(고객사 없음)')+' · '+(u.lineName||'(설비명 없음)');
    if(!gmap[g]){ gmap[g]={name:g,units:[]}; groups.push(gmap[g]); }
    gmap[g].units.push(u);
  });
  var anyDone=false, html='';
  groups.forEach(function(gr,gi){
    var rows='', nAct=0;
    gr.units.forEach(function(u){
      var done=_eqShipDone(u); if(done) anyDone=true; else nAct++;
      var items=_eqrItemsFor(u), dn=items.filter(function(it){return _eqrDone((u.cells||{})[it.id]);}).length;
      var pct=items.length?Math.round(dn*100/items.length):0;
      var txt=[u.unitName||'',_eqrSerial(u),_eqrLocLabel(u)].filter(Boolean).join(' · ');
      var q=(gr.name+' '+txt).toLowerCase();
      rows+='<label class="eqr-pk-row" data-g="'+gi+'" data-done="'+(done?1:0)+'" data-q="'+_esc(q)+'"'+(done?' style="display:none"':'')+'>'
        +'<input type="checkbox" data-u="'+_esc(u.id)+'" data-done="'+(done?1:0)+'" onchange="eqrPickUpdate()"'+(u.id===preId?' checked':'')+'>'
        +'<span class="eqr-pk-t">'+_esc(txt)+'</span><span class="eqr-pk-p">'+(done?'출하 완료':'진행 '+pct+'%')+'</span></label>';
    });
    html+='<div class="eqr-pk-grp" data-g="'+gi+'"'+(nAct?'':' style="display:none"')+'>'
      +'<label class="eqr-pk-gh"><input type="checkbox" onchange="eqrPickGroup(this,'+gi+')"><b>'+_esc(gr.name)+'</b><span class="eqr-pk-p">'+gr.units.length+'대</span></label>'+rows+'</div>';
  });
  mw('<div class="mtit">⬇ 보고용 엑셀 — 호기 선택</div>'
    +'<div style="font-size:11px;color:var(--tx-faint);margin-bottom:8px">한 명이 여러 호기를 맡을 때, 호기를 모두 골라 <b>한 파일</b>로 받습니다. 업체가 작성한 파일을 업로드하면 <b>선택한 모든 호기</b>의 진행 현황·일일업무보고가 한 번에 반영됩니다.</div>'
    +'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px">'
    +'<input id="eqrPkQ" class="eqr-pk-q" placeholder="고객사·설비·호기·시리얼 검색" oninput="eqrPickFilter()">'
    +'<button class="btn sm" onclick="eqrPickAll(true)">보이는 호기 전체 선택</button>'
    +'<button class="btn sm" onclick="eqrPickAll(false)">선택 해제</button>'
    +(_eqAnyFilter()?'<button class="btn sm" onclick="eqrPickScreen()" title="탭 위쪽 필터로 지금 화면에 보이는 호기만 선택합니다">현재 화면 호기 선택</button>':'')
    +(anyDone?'<label style="font-size:11px;color:var(--tx-dim);display:flex;gap:3px;align-items:center;cursor:pointer"><input type="checkbox" id="eqrPkDone" onchange="eqrPickFilter()">출하 완료 호기도 보기</label>':'')
    +'</div>'
    +'<div class="eqr-pk" style="max-height:50vh;overflow-y:auto;border:1px solid var(--bd-main);border-radius:6px;padding:4px 8px">'+(html||'<div style="padding:20px;text-align:center;color:var(--tx-faint);font-size:12px">호기가 없습니다.</div>')+'</div>'
    +'<div class="mfoot"><span id="eqrPkCnt" style="font-size:12px;color:var(--tx-dim);margin-right:auto">0대 선택</span><button class="btn sm" onclick="cm()">취소</button>'
    +'<button class="btn sm pri" id="eqrPkGo" onclick="eqrPickGo()" disabled>⬇ 엑셀 내려받기</button></div>',true);
  eqrPickFilter();
}
function _eqrPkRows(){ return Array.prototype.slice.call(document.querySelectorAll('.eqr-pk-row')); }
function eqrPickFilter(){
  var q=((document.getElementById('eqrPkQ')||{}).value||'').trim().toLowerCase();
  var showDone=!!(document.getElementById('eqrPkDone')||{}).checked;
  var cnt={};
  _eqrPkRows().forEach(function(r){
    var ok=(showDone||r.getAttribute('data-done')!=='1')&&(!q||r.getAttribute('data-q').indexOf(q)>=0);
    r.style.display=ok?'':'none';
    if(!ok&&r.getAttribute('data-done')==='1'){ var cb=r.querySelector('input'); if(cb) cb.checked=false; }   // 숨긴 완료 호기는 선택에서 뺀다
    if(ok) cnt[r.getAttribute('data-g')]=(cnt[r.getAttribute('data-g')]||0)+1;
  });
  Array.prototype.forEach.call(document.querySelectorAll('.eqr-pk-grp'),function(g){ g.style.display=cnt[g.getAttribute('data-g')]?'':'none'; });
  eqrPickUpdate();
}
function eqrPickUpdate(){
  var n=0;
  var vis={};
  _eqrPkRows().forEach(function(r){
    var cb=r.querySelector('input'); if(!cb) return;
    if(cb.checked) n++;
    if(r.style.display!=='none'){ var g=r.getAttribute('data-g'); (vis[g]=vis[g]||[]).push(cb.checked); }
  });
  Array.prototype.forEach.call(document.querySelectorAll('.eqr-pk-grp'),function(g){
    var a=vis[g.getAttribute('data-g')]||[], gc=g.querySelector('.eqr-pk-gh input');
    if(gc){ var on=a.filter(Boolean).length; gc.checked=a.length>0&&on===a.length; gc.indeterminate=on>0&&on<a.length; }
  });
  var c=document.getElementById('eqrPkCnt'), b=document.getElementById('eqrPkGo');
  if(c) c.textContent=n+'대 선택'+(n>_EQR_MAX_UNITS?' (최대 '+_EQR_MAX_UNITS+'대)':'');
  if(b) b.disabled=!(n>0&&n<=_EQR_MAX_UNITS);
}
function eqrPickGroup(el,gi){
  _eqrPkRows().forEach(function(r){
    if(r.getAttribute('data-g')===String(gi)&&r.style.display!=='none'){ var cb=r.querySelector('input'); if(cb) cb.checked=el.checked; }
  });
  eqrPickUpdate();
}
function eqrPickAll(on){
  _eqrPkRows().forEach(function(r){ if(r.style.display!=='none'){ var cb=r.querySelector('input'); if(cb) cb.checked=on; } });
  eqrPickUpdate();
}
function eqrPickScreen(){
  var vis={}; _eqVisibleUnits().forEach(function(u){ vis[u.id]=true; });
  var showDone=document.getElementById('eqrPkDone');
  _eqrPkRows().forEach(function(r){
    var cb=r.querySelector('input'); if(!cb) return;
    var id=cb.getAttribute('data-u');
    cb.checked=!!vis[id]&&r.style.display!=='none';
  });
  eqrPickUpdate();
}
function eqrPickGo(){
  var ids=[]; _eqrPkRows().forEach(function(r){ var cb=r.querySelector('input'); if(cb&&cb.checked) ids.push(cb.getAttribute('data-u')); });
  if(!ids.length) return;
  // 화면(S.equipUnits) 순서대로 담는다
  var order=S.equipUnits.map(function(u){return u.id;});
  ids.sort(function(a,b){return order.indexOf(a)-order.indexOf(b);});
  cm(); eqrDownloadUnits(ids);
}

/* ═══════════ 2) 보고 엑셀 업로드 ═══════════ */
var _eqrPlans=[];
function eqrPickUpload(){
  var inp=document.createElement('input');
  inp.type='file'; inp.accept='.xlsx'; inp.multiple=true;
  inp.onchange=function(){ if(inp.files&&inp.files.length) eqrHandleFiles(Array.prototype.slice.call(inp.files)); };
  inp.click();
}
var _eqrBatchKeys={};
function eqrHandleFiles(files){
  _ensureExcelJS(function(){
    var ind=(typeof showInd==='function')?showInd('보고 엑셀을 읽는 중...'):null;
    var plans=[];
    var chain=Promise.resolve();
    _eqrBatchKeys={};
    files.forEach(function(f){
      chain=chain.then(function(){
        return f.arrayBuffer().then(function(buf){
          var wb=new ExcelJS.Workbook();
          return wb.xlsx.load(buf).then(function(){ _eqrBuildPlans(wb,f.name).forEach(function(p){ plans.push(p); }); });
        }).catch(function(){ plans.push({file:f.name,fatal:'엑셀 파일을 읽을 수 없습니다. 손상되었거나 .xlsx 형식이 아닙니다.'}); });
      });
    });
    chain.then(function(){
      if(ind&&ind.remove) ind.remove(); else if(typeof hideInd==='function') hideInd(ind);
      _eqrPlans=plans; _eqrShowPreview();
    });
  });
}
function _eqrNewPlan(fileName,exportedAt){ return {file:fileName,exportedAt:exportedAt||'',cellChanges:[],repAdds:[],repUpdates:[],warnings:[],skipped:[]}; }

/* 파일 하나 → 호기마다 plan 하나씩(배열) */
function _eqrBuildPlans(wb,fileName){
  var mt=wb.getWorksheet('_meta');
  if(!mt||_eqrCellText(mt.getCell('A1'))!==_EQR_MAGIC) return [{file:fileName,fatal:'이 사이트에서 내려받은 「보고용 엑셀」이 아닙니다. [⬇ 보고용 엑셀]로 받은 파일을 사용해 주세요.'}];
  var ver=parseInt(_eqrCellText(mt.getCell('A2')),10)||1;
  var exportedAt=_eqrCellText(mt.getCell('A5'));
  var n=parseInt(_eqrCellText(mt.getCell('A6')),10)||0, raw='';
  for(var i=0;i<n;i++) raw+=_eqrCellText(mt.getCell(7+i,1));
  var base; try{ base=JSON.parse(raw); }catch(e){ return [{file:fileName,fatal:'파일의 기준 정보가 손상되었습니다. 사이트에서 보고용 엑셀을 다시 받아 작성해 주세요.'}]; }
  var defs, baseU;
  if(ver>=2){
    try{ defs=JSON.parse(_eqrCellText(mt.getCell('A3'))); }catch(e){ defs=null; }
    if(!Array.isArray(defs)||!defs.length) return [{file:fileName,fatal:'파일의 호기 정보가 손상되었습니다. 사이트에서 보고용 엑셀을 다시 받아 작성해 주세요.'}];
    baseU=base.u||{};
  } else {                                   // 처음 버전(한 호기 전용) 파일도 그대로 읽는다
    var uid1=_eqrCellText(mt.getCell('A3'));
    defs=[{id:uid1,label:_eqrCellText(mt.getCell('A4'))}]; baseU={}; baseU[uid1]={cells:base.cells||{},reports:base.reports||{}};
  }
  var plans=[], byId={}, byLabel={};
  defs.forEach(function(d){
    var p=_eqrNewPlan(fileName,exportedAt), unit=_eqrUnit(d.id);
    p.label=d.label;
    if(!unit){ p.title=d.label; p.fatal='이 호기('+d.label+')가 사이트에 없습니다. (삭제되었거나 다른 데이터)'; }
    else { p.unit=unit; p.title=_eqrUnitTitle(unit); }
    byId[d.id]=p; byLabel[d.label]=p; plans.push(p);
  });

  /* 진행현황 — 호기마다 */
  defs.forEach(function(d){
    var p=byId[d.id]; if(p.fatal) return;
    var ws=null;
    wb.eachSheet(function(sh){ if(!ws&&_eqrCellText(sh.getRow(1).getCell(6)).trim()===d.id) ws=sh; });
    if(!ws&&ver<2) ws=wb.getWorksheet('진행현황');
    if(!ws){ p.fatal='진행현황 시트를 찾을 수 없습니다. (시트를 지웠거나 바꾼 것 같습니다)'; return; }
    _eqrPlanProgress(p,ws,baseU[d.id]||{cells:{},reports:{}});
  });

  /* 일일업무보고 — 모든 호기가 한 시트 */
  var dr=wb.getWorksheet('일일업무보고');
  if(dr){
    var off=ver>=2?1:0, lost=_eqrNewPlan(fileName,exportedAt);
    lost.title='호기를 확인해야 하는 보고'; lost.label=lost.title;
    var keys={}, addKeys={}, owner={};
    plans.forEach(function(p){
      if(!p.unit) return;
      keys[p.unit.id]={}; addKeys[p.unit.id]=_eqrBatchKeys[p.unit.id]||(_eqrBatchKeys[p.unit.id]={});
      (p.unit.dailyReports||[]).forEach(function(x){ owner[x.id]=p.unit.id; keys[p.unit.id][_eqrReportKey(x)]=true; });
    });
    // 같은 _id가 여러 행에 있으면(어제 행을 통째로 복사) 내려받은 값 그대로인 행만 원본으로 본다
    var keepRow={}, keepSame={};
    for(var n0=2;n0<=dr.rowCount;n0++){
      var nr=dr.getRow(n0), id0=_eqrCellText(nr.getCell(8+off)).trim();
      if(!id0) continue;
      var base0=null;
      Object.keys(baseU).forEach(function(k){ var b=(baseU[k].reports||{})[id0]; if(b) base0=b; });
      var same0=!!(base0&&_eqrParseDate(nr.getCell(1+off)).val===base0.d&&_eqrCap(_eqrCellText(nr.getCell(5+off)))===_eqrCap(base0.w));
      if(keepRow[id0]===undefined||(same0&&!keepSame[id0])){ keepRow[id0]=n0; keepSame[id0]=same0; }
    }
    for(var q=2;q<=dr.rowCount;q++){
      var rw=dr.getRow(q);
      var lab=ver>=2?_eqrCellText(rw.getCell(1)).trim():'';
      var date=_eqrParseDate(rw.getCell(1+off));
      var f={a:_eqrCap(_eqrCellText(rw.getCell(2+off))),c:_eqrCap(_eqrCellText(rw.getCell(3+off))),h:_eqrCellText(rw.getCell(4+off)).trim(),
        w:_eqrCap(_eqrCellText(rw.getCell(5+off))),i:_eqrCap(_eqrCellText(rw.getCell(6+off))),p:_eqrCap(_eqrCellText(rw.getCell(7+off)))};
      var rid=_eqrCellText(rw.getCell(8+off)).trim();
      if(rid&&keepRow[rid]!==q) rid='';
      var anyText=f.a||f.c||f.h||f.w||f.i||f.p;
      if(date.blank&&!anyText) continue;
      var tag='일일업무보고 '+q+'행'+(lab?' ['+lab+']':'');
      if(date.blank||date.err){ (byLabel[lab]||lost).warnings.push(tag+': 일자가 없거나 형식이 올바르지 않아 건너뜀'); continue; }
      if(!(f.w||f.i||f.p)){ (byLabel[lab]||lost).warnings.push(tag+': 작업 내용·이슈·익일 계획이 모두 비어 있어 건너뜀'); continue; }
      var hc=''; if(f.h!==''){ var hn=parseInt(f.h,10); hc=(isNaN(hn)||hn<0||hn>99)?'':String(hn); }
      var rec={date:date.val,author:f.a,company:f.c,headcount:hc,work:f.w,issue:f.i,plan:f.p};
      if(rid){
        var oid=owner[rid], tp=oid?byId[oid]:null;
        if(!tp){ lost.skipped.push(tag+'('+date.val+'): 사이트에서 삭제된 보고라 반영하지 않음'); continue; }
        if(ver>=2&&lab&&byLabel[lab]&&byLabel[lab]!==tp) tp.warnings.push(tag+': 기존 보고의 호기는 바꿀 수 없어 원래 호기에 반영함');
        var ex=tp.unit.dailyReports.find(function(x){return x.id===rid;});
        var bb=((baseU[tp.unit.id]||{}).reports||{})[rid]||{d:ex.date||'',a:ex.author||'',c:ex.company||'',h:ex.headcount==null?'':String(ex.headcount),w:ex.work||'',i:ex.issue||'',p:ex.plan||''};
        var changed=bb.d!==rec.date||bb.a!==rec.author||bb.c!==rec.company||String(bb.h)!==String(rec.headcount)||_eqrCap(bb.w)!==rec.work||_eqrCap(bb.i)!==rec.issue||_eqrCap(bb.p)!==rec.plan;
        var same=ex.date===rec.date&&(ex.author||'')===rec.author&&(ex.company||'')===rec.company&&String(ex.headcount==null?'':ex.headcount)===String(rec.headcount)&&_eqrCap(ex.work||'')===rec.work&&_eqrCap(ex.issue||'')===rec.issue&&_eqrCap(ex.plan||'')===rec.plan;
        if(changed&&!same) tp.repUpdates.push({id:rid,rec:rec,before:ex});
      } else {
        var np=null;
        if(ver<2) np=plans[0];
        else if(lab) np=byLabel[lab]||null;
        else if(plans.length===1) np=plans[0];
        if(!np){ lost.warnings.push(tag+'('+date.val+'): '+(lab?'알 수 없는 호기라':'호기가 선택되지 않아')+' 건너뜀 — 「호기」 칸에서 호기를 선택해 주세요'); continue; }
        if(!np.unit) continue;                                   // 사이트에 없는 호기는 호기 단위 오류로 이미 표시됨
        var k=_eqrReportKey(rec), uid=np.unit.id;
        var full=k+'|'+(rec.issue||'').replace(/\s+/g,'')+'|'+(rec.plan||'').replace(/\s+/g,'');
        if(addKeys[uid][full]){ np.skipped.push(tag+'('+date.val+'): 이미 같은 보고가 있어 반영하지 않음'); continue; }
        addKeys[uid][full]=true;
        var prev=rec.work?(np.unit.dailyReports||[]).find(function(x){return x.src==='excel'&&_eqrReportKey(x)===k;}):null;
        if(prev){
          var iss=rec.issue||prev.issue||'', pln=rec.plan||prev.plan||'';
          if(_eqrCap(prev.issue||'')===_eqrCap(iss)&&_eqrCap(prev.plan||'')===_eqrCap(pln)){ np.skipped.push(tag+'('+date.val+'): 이미 같은 보고가 있어 반영하지 않음'); continue; }
          rec.issue=iss; rec.plan=pln; np.repUpdates.push({id:prev.id,rec:rec,before:prev}); continue;
        }
        if(keys[uid][k]&&!rec.issue&&!rec.plan){ np.skipped.push(tag+'('+date.val+'): 이미 같은 보고가 있어 반영하지 않음'); continue; }
        np.repAdds.push(rec);
      }
    }
    plans.forEach(function(p){
      if(p.unit&&!p.fatal&&(p.unit.dailyReports||[]).length+p.repAdds.length>_EQR_MAX_REPORTS) p.fatal='일일보고가 호기당 최대 '+_EQR_MAX_REPORTS+'건을 넘습니다.';
    });
    if(lost.warnings.length||lost.skipped.length) plans.push(lost);
  }
  return plans;
}

/* 호기 한 대의 진행현황 시트 → 변경 목록 */
function _eqrPlanProgress(plan,ws,baseUnit){
  var unit=plan.unit;
  var items=_eqrItemsFor(unit), byId={}, byName={};
  items.forEach(function(it){ byId[it.id]=it; byName[it.name]=it; });
  var seen={}, bcells=baseUnit.cells||{}, agIn={}, fullIn=null;
  var fullItem=_eqFullRunItem();
  for(var r=_EQR_HEAD_ROW+1;r<=ws.rowCount;r++){
    var row=ws.getRow(r);
    var id=_eqrCellText(row.getCell(6)).trim(), nm=_eqrCellText(row.getCell(2)).trim();
    if(id==='__agStart'||id==='__agEnd'){ agIn[id==='__agStart'?'s':'e']=_eqrParseDate(row.getCell(3)); continue; }
    var it=byId[id]||byName[nm];
    if(!it){
      var known=(S.equipItems||[]).find(function(x){return x.id===id;});
      if(known){
        var b0=bcells[id]||{d:'',n:''}, d1=_eqrParseDate(row.getCell(3)), n1=_eqrCap(_eqrCellText(row.getCell(5)));
        if((!d1.err&&!d1.blank&&d1.val!==b0.d)||(n1&&n1!==_eqrCap(b0.n||''))) plan.warnings.push('「'+known.name+'」은 지금 사이트에서 해당 없음·숨김 상태라 반영하지 않음');
      }
      continue;
    }
    if(seen[it.id]) continue; seen[it.id]=true;
    var b=bcells[it.id]||{d:'',n:''};
    var cur=(unit.cells||{})[it.id], curDone=_eqrDone(cur), curD=curDone?(cur.doneDate||''):'', curN=cur&&cur.note?cur.note:'';
    if(fullItem&&it.id===fullItem.id){ var fd=_eqrParseDate(row.getCell(3)); if(!fd.err&&!fd.blank) fullIn=fd.val; }
    var pd=it.id===_EQ_AGING_ID?{skip:true}:_eqrParseDate(row.getCell(3));   // 에이징 행의 완료일은 수식
    if(pd.skip){}
    else if(pd.err){ plan.warnings.push('「'+it.name+'」 완료일 형식 오류('+(pd.raw||'')+') — 이 항목은 건너뜀'); }
    else {
      var newD=pd.blank?'':pd.val;
      var dateSame=newD?(curDone&&curD===newD):!curDone;   // 사이트 값이 이미 같으면 반영할 것이 없다(같은 파일 재업로드)
      var undoD=!newD&&!b.d&&curDone&&cur.xl&&cur.xl.k===plan.exportedAt&&cur.xl.d===curD;   // 같은 파일로 올렸던 완료일을 지운 경우
      if((newD!==b.d&&!dateSame)||undoD){
        plan.cellChanges.push({itemId:it.id,name:it.name,kind:'date',from:undoD?curD:b.d,to:newD,site:curD,siteDiff:(curD!==b.d)||(!curDone&&!!b.d)});
      }
    }
    var newN=_eqrCap(_eqrCellText(row.getCell(5)));
    var undoN=!newN&&!b.n&&curN&&cur.xlN&&cur.xlN.k===plan.exportedAt&&cur.xlN.d===_eqrCap(curN);
    if((newN!==_eqrCap(b.n||'')&&newN!==_eqrCap(curN))||undoN){
      plan.cellChanges.push({itemId:it.id,name:it.name,kind:'note',from:undoN?curN:(b.n||''),to:newN,site:curN,siteDiff:_eqrCap(curN)!==_eqrCap(b.n||'')});
    }
  }
  // 에이징 기간
  if(agIn.s&&agIn.e&&byId[_EQ_AGING_ID]){
    var ag=byId[_EQ_AGING_ID].name;
    if(agIn.s.err||agIn.e.err){ plan.warnings.push('「'+ag+'」 날짜 형식 오류 — 에이징 기간은 건너뜀'); return; }
    var ns=agIn.s.blank?'':agIn.s.val, ne=agIn.e.blank?'':agIn.e.val;
    var bb=bcells[_EQ_AGING_ID]||{}, cc=(unit.cells||{})[_EQ_AGING_ID]||{};
    if((ns===(bb.as||'')&&ne===(bb.ae||''))||(ns===(cc.agStart||'')&&ne===(cc.agEnd||''))) return;
    var fc=fullItem?(unit.cells||{})[fullItem.id]:null;
    if(fullIn&&!_eqrDone(fc)) fc={percent:100,doneDate:fullIn};
    var err=_eqAgingError(ns,ne,fc);
    if(err){ plan.warnings.push('「'+ag+'」 '+err+' — 에이징 기간은 건너뜀'); return; }
    plan.cellChanges.push({itemId:_EQ_AGING_ID,name:ag,kind:'aging',from:{s:bb.as||'',e:bb.ae||''},to:{s:ns,e:ne},
      siteDiff:(cc.agStart||'')!==(bb.as||'')||(cc.agEnd||'')!==(bb.ae||''),site:(cc.agStart||'')+'~'+(cc.agEnd||'')});
  }
}

function _eqrFmtD(s){ return s?String(s).slice(2).replace(/-/g,'.'):'(없음)'; }
function _eqrShowPreview(){
  var total=0, html='';
  _eqrPlans.forEach(function(p,idx){
    html+='<div style="border:1px solid var(--bd-main);border-radius:6px;padding:10px 12px;margin-bottom:10px">';
    html+='<div style="font-weight:700;font-size:13px">'+_esc(p.title||p.file)+'</div>';
    html+='<div style="font-size:11px;color:var(--tx-faint);margin-bottom:6px">파일: '+_esc(p.file)+(p.exportedAt?' · 내려받은 시각 '+_esc(p.exportedAt.slice(0,16).replace('T',' ')):'')+'</div>';
    if(p.fatal){ html+='<div style="color:#d05050;font-size:12px">⚠ '+_esc(p.fatal)+' — 이 파일은 반영하지 않습니다.</div></div>'; return; }
    var n=p.cellChanges.length+p.repAdds.length+p.repUpdates.length; total+=n;
    if(!n&&p.unit) html+='<div style="font-size:12px;color:var(--tx-dim)">반영할 변경이 없습니다. (기준값과 같거나 이미 반영됨)</div>';
    if(p.cellChanges.length){
      html+='<div style="font-size:11px;font-weight:700;margin:6px 0 3px">진행현황 변경 '+p.cellChanges.length+'건</div><ul style="margin:0 0 4px 16px;padding:0;font-size:12px">';
      p.cellChanges.forEach(function(c){
        var line;
        if(c.kind==='date') line=c.to?('<b>'+_esc(c.name)+'</b>: 완료 처리 '+_eqrFmtD(c.to)+(c.from?' (이전 '+_eqrFmtD(c.from)+')':'')):('<b style="color:#d05050">'+_esc(c.name)+'</b>: <span style="color:#d05050">완료 취소</span> (이전 '+_eqrFmtD(c.from)+')');
        else if(c.kind==='aging'){ var an=_eqAgingDays({agStart:c.to.s,agEnd:c.to.e});
          line='<b>'+_esc(c.name)+'</b>: '+_eqrFmtD(c.to.s)+' ~ '+_eqrFmtD(c.to.e)+(an===null?' (진행 중)':(an>=_EQ_AGING_DAYS?' → 완료 ('+an+'일)':' → 미달 ('+an+'일 진행)')); }
        else line='<b>'+_esc(c.name)+'</b> 특이사항: '+(c.to?_esc(c.to.length>60?c.to.slice(0,60)+'…':c.to):'<span style="color:#d05050">(삭제)</span>');
        if(c.siteDiff) line+=' <span style="color:#d09020">※ 내려받은 뒤 사이트에서 값이 바뀌어 있었음(현재 '+(c.kind==='date'?_eqrFmtD(c.site):_esc(String(c.site||'(없음)').slice(0,30)))+') — 엑셀 값으로 덮어씀</span>';
        html+='<li>'+line+'</li>';
      });
      html+='</ul>';
    }
    if(p.repAdds.length||p.repUpdates.length){
      html+='<div style="font-size:11px;font-weight:700;margin:6px 0 3px">일일업무보고 신규 '+p.repAdds.length+'건 · 수정 '+p.repUpdates.length+'건</div><ul style="margin:0 0 4px 16px;padding:0;font-size:12px">';
      p.repAdds.forEach(function(r){ html+='<li>신규 '+_eqrFmtD(r.date)+' '+_esc(r.author||'')+' — '+_esc((r.work||r.issue||r.plan).slice(0,50))+'</li>'; });
      p.repUpdates.forEach(function(u){ html+='<li>수정 '+_eqrFmtD(u.rec.date)+' '+_esc(u.rec.author||'')+' — '+_esc((u.rec.work||u.rec.issue||u.rec.plan).slice(0,50))+'</li>'; });
      html+='</ul>';
    }
    if(p.warnings.length) html+='<div style="font-size:11px;color:#d09020;margin-top:4px">'+p.warnings.map(function(w){return '⚠ '+_esc(w);}).join('<br>')+'</div>';
    if(p.skipped.length) html+='<div style="font-size:11px;color:var(--tx-faint);margin-top:4px">'+p.skipped.map(function(w){return '· '+_esc(w);}).join('<br>')+'</div>';
    html+='</div>';
  });
  mw('<div class="mtit">📥 보고 엑셀 업로드 — 반영 내용 확인</div>'
    +'<div style="font-size:11px;color:var(--tx-faint);margin-bottom:10px">파일을 내려받을 때 값과 <b>달라진 칸만</b> 반영합니다. 아래 내용을 확인하고 [반영]을 눌러 주세요.</div>'
    +'<div style="max-height:56vh;overflow-y:auto">'+html+'</div>'
    +'<div class="mfoot"><button class="btn sm" onclick="cm()">취소</button>'
    +(total?'<button class="btn sm pri" onclick="eqrApplyPlans()">반영 ('+total+'건)</button>':'')+'</div>',true);
}
function eqrApplyPlans(){
  var cellN=0, addN=0, updN=0, now=Date.now();
  var touched={};
  _eqrPlans.forEach(function(p){
    if(p.fatal||!p.unit) return;
    var unit=_eqrUnit(p.unit.id); if(!unit) return;
    var any=false;
    p.cellChanges.forEach(function(c){
      if(!unit.cells) unit.cells={};
      var old=_migrateEquipCell(unit.cells[c.itemId]);
      var cell={na:false,planDate:old.planDate||'',percent:old.percent,doneDate:old.doneDate||'',note:old.note||''};
      if(old.agStart||old.agEnd){ cell.agStart=old.agStart||''; cell.agEnd=old.agEnd||''; }
      if(c.kind==='date'){ cell.percent=c.to?100:0; cell.doneDate=c.to||''; }
      else if(c.kind==='aging') cell=_eqAgingCell(c.to.s,c.to.e,cell.note);
      else cell.note=c.to;
      var raw=unit.cells[c.itemId]||{};
      if(raw.xl) cell.xl=raw.xl;
      if(raw.xlN) cell.xlN=raw.xlN;
      if(c.kind==='date') cell.xl={k:p.exportedAt,d:c.to||''};
      if(c.kind==='note') cell.xlN={k:p.exportedAt,d:_eqrCap(c.to||'')};
      cell.mt=now;
      unit.cells[c.itemId]=cell; cellN++; any=true;
    });
    if(p.repAdds.length||p.repUpdates.length){
      if(!unit.dailyReports) unit.dailyReports=[];
      p.repAdds.forEach(function(r){
        unit.dailyReports.push({id:genId('dr',unit.dailyReports),date:r.date,author:r.author,company:r.company,headcount:r.headcount,work:r.work,issue:r.issue,plan:r.plan,src:'excel',at:now,file:p.file});
        addN++; any=true;
      });
      p.repUpdates.forEach(function(u){
        var ex=unit.dailyReports.find(function(x){return x.id===u.id;}); if(!ex) return;
        ex.date=u.rec.date; ex.author=u.rec.author; ex.company=u.rec.company; ex.headcount=u.rec.headcount;
        ex.work=u.rec.work; ex.issue=u.rec.issue; ex.plan=u.rec.plan; ex.at=now; ex.file=p.file;
        updN++; any=true;
      });
    }
    if(any){
      if(p.cellChanges.length) unit.cellsMt=now;
      unit.lastExcel={at:now,file:p.file};
      _touch(unit); touched[unit.id]=true;
    }
  });
  _eqrPlans=[];
  if(cellN||addN||updN) saveData();
  cm();
  if(typeof renderEquipGrid==='function') renderEquipTab();
  setTimeout(function(){ alert('반영했습니다.\n호기 '+Object.keys(touched).length+'대 · 진행현황 '+cellN+'건 · 일일보고 신규 '+addN+'건 · 수정 '+updN+'건'); },50);
}

/* ═══════════ 3) 화면: 호기 칸 버튼 + 일일보고 보기 ═══════════ */
function eqrUnitToolsHtml(unit){
  var reps=unit.dailyReports||[], n=reps.length, lastD='';
  reps.forEach(function(r){ if((r.date||'')>lastD) lastD=r.date; });
  return '<div class="eqr-tools">'
    +'<button class="eqr-btn" title="외주 협력 업체에 전달할 보고용 엑셀(진행현황·일일업무보고)을 내려받습니다" onclick="event.stopPropagation();eqrDownloadUnit(\''+unit.id+'\')">⬇ 보고용 엑셀</button>'
    +'<button class="eqr-btn'+(n?' has':'')+'" title="'+(n?'최근 보고 '+_esc(lastD):'엑셀로 올라온 일일업무보고를 봅니다')+'" onclick="event.stopPropagation();eqrOpenReports(\''+unit.id+'\')">📝 일일보고'+(n?' '+n+(lastD?' · '+lastD.slice(2).replace(/-/g,'.'):''):'')+'</button>'
    +'</div>';
}
function eqrOpenReports(unitId){
  var unit=_eqrUnit(unitId); if(!unit) return;
  var reps=_eqrSortedReports(unit,true);
  var body=reps.length?reps.map(function(r){
    function blk(label,txt){ return txt?'<div style="margin-top:5px"><span style="font-size:10px;font-weight:700;color:var(--tx-faint)">'+label+'</span><div style="white-space:pre-wrap;font-size:12px;line-height:1.55">'+_esc(txt)+'</div></div>':''; }
    return '<div style="border:1px solid var(--bd-main);border-radius:6px;padding:9px 12px;margin-bottom:8px">'
      +'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'
      +'<b style="font-size:13px">'+_esc(r.date||'')+'</b>'
      +'<span style="font-size:12px;color:var(--tx-dim)">'+_esc([r.author,r.company].filter(Boolean).join(' · '))+(r.headcount!==''&&r.headcount!=null?' · 투입 '+_esc(r.headcount)+'명':'')+'</span>'
      +'<span style="flex:1"></span>'
      +'<button class="btn sm warn" onclick="eqrDeleteReport(\''+unit.id+'\',\''+_esc(r.id)+'\')">삭제</button></div>'
      +blk('작업 내용',r.work)+blk('이슈·요청사항',r.issue)+blk('익일 계획',r.plan)+'</div>';
  }).join(''):'<div style="padding:24px;text-align:center;color:var(--tx-faint);font-size:12px">아직 올라온 일일업무보고가 없습니다.<br>[⬇ 보고용 엑셀]을 협력 업체에 전달하고, 작성된 파일을 [⬆ 보고 엑셀 업로드]로 올려 주세요.</div>';
  mw('<div class="mtit">📝 일일업무보고</div>'
    +'<div style="font-size:12px;color:var(--tx-dim);margin-bottom:4px">'+_esc(_eqrUnitTitle(unit))+'</div>'
    +'<div style="font-size:11px;color:var(--tx-faint);margin-bottom:10px">'+(unit.lastExcel?'마지막 엑셀 반영: '+_esc(new Date(unit.lastExcel.at).toLocaleString('ko-KR'))+' ('+_esc(unit.lastExcel.file||'')+')':'엑셀 반영 이력 없음')+' · 총 '+reps.length+'건</div>'
    +'<div style="max-height:58vh;overflow-y:auto">'+body+'</div>'
    +'<div class="mfoot"><button class="btn sm" onclick="eqrDownloadUnit(\''+unit.id+'\')">⬇ 보고용 엑셀</button><button class="btn sm" onclick="cm()">닫기</button></div>',true);
}
function eqrDeleteReport(unitId,rid){
  var unit=_eqrUnit(unitId); if(!unit||!unit.dailyReports) return;
  var r=unit.dailyReports.find(function(x){return x.id===rid;}); if(!r) return;
  if(!confirm(r.date+' 일일보고를 삭제하시겠습니까?\n(이미 받아 간 엑셀의 같은 줄을 다시 올려도 삭제한 보고는 되살아나지 않습니다)')) return;
  unit.dailyReports=unit.dailyReports.filter(function(x){return x.id!==rid;});
  _markDeleted('dailyReports',rid);
  _touch(unit); saveData(); renderEquipGrid(); eqrOpenReports(unitId);
}
