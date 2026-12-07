/* ════════════════════════════════════════════════════════════════
   HQ 설비 셋업 — 외주 협력 업체용 보고 엑셀 (2026-12-07 사용자 요청)
   · 협력 업체 엔지니어는 이 사이트에 접근할 수 없으므로, 호기마다 "보고용 엑셀"을 내려받아 전달 →
     업체가 진행 현황(항목별 완료일·특이사항)과 일일 업무보고를 적어 보내면 →
     BU2 직원이 이 탭의 [보고 엑셀 업로드]로 올려 사이트에 반영한다.
   · 엑셀 구조: [작성 안내] [진행현황] [일일업무보고] + 숨김 시트 [_meta](호기 ID·내려받을 때의 값)
   · 반영 규칙: 내려받을 때(기준값)와 달라진 칸만 반영한다 → 그 사이 사이트에서 다른 사람이 고친 값을 덮어쓰지 않는다.
     (다시 올려도 같은 일일보고가 중복으로 쌓이지 않는다)
   · 일일보고는 호기 레코드의 dailyReports 배열에 저장된다(별도 서버 변경 없음).
════════════════════════════════════════════════════════════════ */
var _EQR_MAGIC='BU2-HQ-SETUP-REPORT';
var _EQR_VER=1;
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

/* ═══════════ 1) 보고용 엑셀 내려받기 ═══════════ */
function eqrDownloadUnit(unitId){
  var unit=_eqrUnit(unitId);
  if(!unit){ alert('호기를 찾을 수 없습니다.'); return; }
  _ensureExcelJS(function(){ _eqrBuildAndSave(unit); });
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
function _eqrBuildAndSave(unit){
  var items=_eqrItemsFor(unit);
  var wb=new ExcelJS.Workbook();
  wb.creator='BU2 일정 관리'; wb.created=new Date();
  var INPUT='FFFFF7CC', HEAD='FF1F3D63', LOCK='FFF1F3F7';
  var base={cells:{},reports:{}};
  var title=_eqrUnitTitle(unit);

  /* ── 작성 안내 ── */
  var g=wb.addWorksheet('작성 안내');
  g.columns=[{width:4},{width:110}];
  g.getCell('B1').value='HQ 설비 셋업 진행 보고서 — 작성 안내';
  _eqrXs(g.getCell('B1'),{size:15,bold:true,noBorder:true,fg:'FF1F3D63'});
  var guide=[
    '대상 설비: '+title,
    '',
    '1. 노란색 칸만 입력해 주세요. (회색 칸은 수정하지 않습니다)',
    '2. [진행현황] 시트: 작업을 마친 항목의 「완료일」을 날짜로 입력합니다. (예: 2026-12-07) 완료되지 않은 항목은 비워 둡니다.',
    '    · 특이사항이 있으면 「특이사항」 칸에 적습니다. (예: 부품 입고 지연으로 일정 연기)',
    '    · 잘못 입력한 완료일을 지우면 미완료로 되돌아갑니다.',
    '3. [일일업무보고] 시트: 하루에 한 줄씩 작성합니다. 「일자」는 필수이고, 작성자·소속·투입 인원·작업 내용·이슈·익일 계획을 적습니다.',
    '    · 이미 올라와 있는 보고도 고쳐 쓸 수 있습니다. (고친 줄만 반영됩니다) 새 보고는 맨 아래 빈 줄에 추가하세요.',
    '4. 시트 이름, 항목(행) 순서, 숨겨진 열·시트는 바꾸거나 지우지 마세요. 파일이 반영되지 않을 수 있습니다.',
    '5. 금액·계약 조건 등 민감한 정보는 적지 마세요.',
    '6. 작성이 끝나면 파일을 그대로 인텍플러스 BU2 담당자에게 전달해 주세요. 담당자가 일정관리 사이트에 업로드하면 반영됩니다.',
    '',
    '파일 생성: '+_eqrToday()+' (이 날짜 기준의 사이트 값이 기준입니다. 이후 사이트에서 바뀐 값은 파일에서 고치지 않은 한 그대로 유지됩니다.)'
  ];
  guide.forEach(function(t,i){
    var c=g.getCell(i+3,2); c.value=t; _eqrXs(c,{noBorder:true,wrap:true});
  });

  /* ── 진행현황 ── */
  var ws=wb.addWorksheet('진행현황');
  ws.columns=[{width:14},{width:34},{width:16},{width:12},{width:62},{width:12,hidden:true}];
  ws.mergeCells('A1:E1');
  ws.getCell('A1').value='HQ 설비 셋업 진행 현황 — 노란 칸(완료일·특이사항)만 입력하세요';
  _eqrXs(ws.getCell('A1'),{size:13,bold:true,bg:HEAD,fg:'FFFFFFFF',noBorder:true,h:'left'});
  ws.getRow(1).height=28;
  var info=[['고객사',unit.autoCustomer||(_eqSite(unit.siteId)||{}).name||''],['설비명',unit.lineName||''],['호기',unit.unitName||''],
    ['시리얼',_eqrSerial(unit)],['셋업 위치',_eqrLocLabel(unit)]];
  info.forEach(function(p,i){
    var r=i+2; ws.mergeCells('B'+r+':E'+r);
    ws.getCell('A'+r).value=p[0]; _eqrXs(ws.getCell('A'+r),{bold:true,bg:LOCK});
    ws.getCell('B'+r).value=p[1]; _eqrXs(ws.getCell('B'+r),{bg:LOCK});
  });
  var first=_EQR_HEAD_ROW+1, last=_EQR_HEAD_ROW+items.length;
  ws.getCell('A7').value='진행률'; _eqrXs(ws.getCell('A7'),{bold:true,bg:LOCK});
  ws.mergeCells('B7:E7');
  var doneN=items.filter(function(it){return _eqrDone((unit.cells||{})[it.id]);}).length;
  ws.getCell('B7').value={formula:'IF(COUNTA(C'+first+':C'+last+')=0,0,COUNTA(C'+first+':C'+last+')/ROWS(C'+first+':C'+last+'))',result:items.length?doneN/items.length:0};
  ws.getCell('B7').numFmt='0%'; _eqrXs(ws.getCell('B7'),{bold:true,bg:LOCK,h:'left'});
  ws.mergeCells('A8:E8');
  ws.getCell('A8').value='완료일을 입력하면 상태가 「완료」로 바뀌고 진행률이 자동 계산됩니다. 항목 순서·이름은 바꾸지 마세요.';
  _eqrXs(ws.getCell('A8'),{noBorder:true,fg:'FF6B7280',size:9});
  ['No','셋업 항목','완료일','상태','특이사항'].forEach(function(h,i){
    var c=ws.getRow(_EQR_HEAD_ROW).getCell(i+1); c.value=h; _eqrXs(c,{bold:true,bg:HEAD,fg:'FFFFFFFF',h:'center'});
  });
  ws.getRow(_EQR_HEAD_ROW).getCell(6).value='_id';
  ws.getRow(_EQR_HEAD_ROW).height=24;
  items.forEach(function(it,i){
    var r=_EQR_HEAD_ROW+1+i, row=ws.getRow(r);
    var c=(unit.cells||{})[it.id], ok=_eqrDone(c);
    row.getCell(1).value=i+1; _eqrXs(row.getCell(1),{bg:LOCK,h:'center'});
    row.getCell(2).value=it.name; _eqrXs(row.getCell(2),{bg:LOCK});
    var dc=row.getCell(3);
    var m=ok&&c.doneDate?/^(\d{4})-(\d{2})-(\d{2})/.exec(c.doneDate):null;
    if(m) dc.value=new Date(Date.UTC(+m[1],+m[2]-1,+m[3])); else if(ok) dc.value=null;
    dc.numFmt='yyyy-mm-dd'; _eqrXs(dc,{bg:INPUT,h:'center'});
    dc.dataValidation={type:'date',operator:'greaterThan',formulae:[new Date(Date.UTC(2020,0,1))],allowBlank:true,
      showInputMessage:true,promptTitle:'완료일',prompt:'작업을 마쳤으면 날짜를 입력하세요. (예: 2026-12-07) 미완료는 비워 둡니다.',
      showErrorMessage:true,errorStyle:'stop',errorTitle:'날짜만 입력',error:'완료일을 날짜로 입력해 주세요 (예: 2026-12-07).'};
    row.getCell(4).value={formula:'IF(C'+r+'<>"","완료","미완료")',result:(ok&&m)?'완료':'미완료'};
    _eqrXs(row.getCell(4),{bg:LOCK,h:'center'});
    var nc=row.getCell(5); nc.value=c&&c.note?String(c.note):''; _eqrXs(nc,{bg:INPUT,v:'top'});
    row.getCell(6).value=it.id;
    base.cells[it.id]={d:(ok&&m)?c.doneDate.slice(0,10):'',n:c&&c.note?_eqrCap(c.note):''};
    row.height=Math.max(20,(c&&c.note)?Math.min(15*Math.ceil(String(c.note).length/50),150):20);
  });
  ws.addConditionalFormatting({ref:'C'+first+':D'+last,rules:[{type:'expression',priority:1,formulae:['LEN($C'+first+')>0'],
    style:{font:{color:{argb:'FF1B7A43'},bold:true},fill:{type:'pattern',pattern:'solid',bgColor:{argb:'FFD9F2E3'}}}}]});
  ws.views=[{state:'frozen',ySplit:_EQR_HEAD_ROW}];

  /* ── 일일업무보고 ── */
  var dr=wb.addWorksheet('일일업무보고');
  dr.columns=[{width:13},{width:14},{width:16},{width:10},{width:60},{width:42},{width:42},{width:12,hidden:true}];
  ['일자','작성자','소속(업체)','투입 인원','작업 내용','이슈·요청사항','익일 계획','_id'].forEach(function(h,i){
    var c=dr.getRow(1).getCell(i+1); c.value=h; _eqrXs(c,{bold:true,bg:HEAD,fg:'FFFFFFFF',h:'center'});
  });
  dr.getRow(1).height=24;
  dr.getCell('A1').note='하루에 한 줄씩 작성하세요. 일자는 필수입니다. (예: 2026-12-07)';
  var reps=_eqrSortedReports(unit,false), RN=reps.length+_EQR_BLANK_ROWS;
  for(var i=0;i<RN;i++){
    var rr=dr.getRow(i+2), rp=reps[i];
    var vals=[null,'','',null,'','','',''];
    if(rp){
      var mm=/^(\d{4})-(\d{2})-(\d{2})/.exec(rp.date||'');
      vals=[mm?new Date(Date.UTC(+mm[1],+mm[2]-1,+mm[3])):null,rp.author||'',rp.company||'',rp.headcount===''||rp.headcount==null?null:Number(rp.headcount),rp.work||'',rp.issue||'',rp.plan||'',rp.id];
      base.reports[rp.id]={d:rp.date||'',a:rp.author||'',c:rp.company||'',h:rp.headcount==null?'':String(rp.headcount),w:rp.work||'',i:rp.issue||'',p:rp.plan||''};
    }
    for(var k=0;k<7;k++){
      var cc=rr.getCell(k+1); cc.value=vals[k]; _eqrXs(cc,{bg:INPUT,v:'top',h:(k===0||k===3)?'center':'left'});
      if(k===0){ cc.numFmt='yyyy-mm-dd';
        cc.dataValidation={type:'date',operator:'greaterThan',formulae:[new Date(Date.UTC(2020,0,1))],allowBlank:true,showErrorMessage:true,errorStyle:'stop',errorTitle:'날짜만 입력',error:'일자를 날짜로 입력해 주세요 (예: 2026-12-07).'}; }
      if(k===3) cc.dataValidation={type:'whole',operator:'between',formulae:[0,99],allowBlank:true,showErrorMessage:true,errorStyle:'stop',errorTitle:'숫자만 입력',error:'투입 인원은 0~99 사이의 숫자로 입력해 주세요.'};
    }
    rr.getCell(8).value=vals[7]||null;
    if(rp) rr.height=Math.max(20,Math.min(15*Math.ceil(Math.max(String(rp.work||'').length/55,String(rp.issue||'').length/38,String(rp.plan||'').length/38,1)),200));
  }
  dr.views=[{state:'frozen',ySplit:1}];

  /* ── _meta (숨김) ── */
  var mt=wb.addWorksheet('_meta'); mt.state='veryHidden';
  var raw=JSON.stringify(base), chunks=[];
  for(var p=0;p<raw.length;p+=30000) chunks.push(raw.slice(p,p+30000));
  mt.getCell('A1').value=_EQR_MAGIC; mt.getCell('A2').value=_EQR_VER; mt.getCell('A3').value=unit.id;
  mt.getCell('A4').value=title; mt.getCell('A5').value=new Date().toISOString(); mt.getCell('A6').value=chunks.length;
  chunks.forEach(function(ch,i){ mt.getCell(7+i,1).value=ch; });

  wb.views=[{activeTab:1}];
  wb.xlsx.writeBuffer().then(function(buf){
    var blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    var url=URL.createObjectURL(blob), a=document.createElement('a');
    var nm=['HQ셋업보고',unit.autoCustomer||'',unit.lineName||'',unit.unitName||'',_eqrToday().replace(/-/g,'')].filter(Boolean).join('_').replace(/[\\\/:*?"<>|\s]+/g,'_');
    a.href=url; a.download=nm+'.xlsx'; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(url);},1500);
  });
}

/* ═══════════ 2) 보고 엑셀 업로드 ═══════════ */
var _eqrPlans=[];
function eqrPickUpload(){
  var inp=document.createElement('input');
  inp.type='file'; inp.accept='.xlsx'; inp.multiple=true;
  inp.onchange=function(){ if(inp.files&&inp.files.length) eqrHandleFiles(Array.prototype.slice.call(inp.files)); };
  inp.click();
}
function eqrHandleFiles(files){
  _ensureExcelJS(function(){
    var ind=(typeof showInd==='function')?showInd('보고 엑셀을 읽는 중...'):null;
    var plans=[];
    var chain=Promise.resolve();
    files.forEach(function(f){
      chain=chain.then(function(){
        return f.arrayBuffer().then(function(buf){
          var wb=new ExcelJS.Workbook();
          return wb.xlsx.load(buf).then(function(){ plans.push(_eqrBuildPlan(wb,f.name)); });
        }).catch(function(){ plans.push({file:f.name,fatal:'엑셀 파일을 읽을 수 없습니다. 손상되었거나 .xlsx 형식이 아닙니다.'}); });
      });
    });
    chain.then(function(){
      if(ind&&ind.remove) ind.remove(); else if(typeof hideInd==='function') hideInd(ind);
      _eqrPlans=plans; _eqrShowPreview();
    });
  });
}
function _eqrBuildPlan(wb,fileName){
  var plan={file:fileName,cellChanges:[],repAdds:[],repUpdates:[],warnings:[],skipped:[]};
  var mt=wb.getWorksheet('_meta');
  if(!mt||_eqrCellText(mt.getCell('A1'))!==_EQR_MAGIC){ plan.fatal='이 사이트에서 내려받은 「보고용 엑셀」이 아닙니다. 호기 칸의 [⬇ 보고용 엑셀]로 받은 파일을 사용해 주세요.'; return plan; }
  var unitId=_eqrCellText(mt.getCell('A3'));
  var unit=_eqrUnit(unitId);
  if(!unit){ plan.fatal='이 파일의 호기('+_eqrCellText(mt.getCell('A4'))+')가 사이트에 없습니다. (삭제되었거나 다른 데이터)'; return plan; }
  plan.unit=unit; plan.title=_eqrUnitTitle(unit);
  plan.exportedAt=_eqrCellText(mt.getCell('A5'));
  var n=parseInt(_eqrCellText(mt.getCell('A6')),10)||0, raw='';
  for(var i=0;i<n;i++) raw+=_eqrCellText(mt.getCell(7+i,1));
  var base; try{ base=JSON.parse(raw); }catch(e){ plan.fatal='파일의 기준 정보가 손상되었습니다. 사이트에서 보고용 엑셀을 다시 받아 작성해 주세요.'; return plan; }
  base.cells=base.cells||{}; base.reports=base.reports||{};

  /* 진행현황 */
  var ws=wb.getWorksheet('진행현황');
  if(!ws){ plan.fatal='「진행현황」 시트를 찾을 수 없습니다.'; return plan; }
  var items=_eqrItemsFor(unit), byId={}, byName={};
  items.forEach(function(it){ byId[it.id]=it; byName[it.name]=it; });
  var seen={};
  for(var r=_EQR_HEAD_ROW+1;r<=ws.rowCount;r++){
    var row=ws.getRow(r);
    var id=_eqrCellText(row.getCell(6)).trim(), nm=_eqrCellText(row.getCell(2)).trim();
    var it=byId[id]||byName[nm];
    if(!it) continue;
    if(seen[it.id]) continue; seen[it.id]=true;
    var b=base.cells[it.id]||{d:'',n:''};
    var cur=(unit.cells||{})[it.id], curDone=_eqrDone(cur), curD=curDone?(cur.doneDate||''):'', curN=cur&&cur.note?cur.note:'';
    var pd=_eqrParseDate(row.getCell(3));
    if(pd.err){ plan.warnings.push('「'+it.name+'」 완료일 형식 오류('+(pd.raw||'')+') — 이 항목은 건너뜀'); }
    else {
      var newD=pd.blank?'':pd.val;
      var dateSame=newD?(curDone&&curD===newD):!curDone;   // 사이트 값이 이미 같으면 반영할 것이 없다(같은 파일 재업로드)
      if(newD!==b.d&&!dateSame){
        plan.cellChanges.push({itemId:it.id,name:it.name,kind:'date',from:b.d,to:newD,site:curD,siteDiff:(curD!==b.d)||(!curDone&&!!b.d)});
      }
    }
    var newN=_eqrCap(_eqrCellText(row.getCell(5)));
    if(newN!==_eqrCap(b.n||'')&&newN!==_eqrCap(curN)){
      plan.cellChanges.push({itemId:it.id,name:it.name,kind:'note',from:b.n||'',to:newN,site:curN,siteDiff:_eqrCap(curN)!==_eqrCap(b.n||'')});
    }
  }

  /* 일일업무보고 */
  var dr=wb.getWorksheet('일일업무보고');
  if(dr){
    var existing=unit.dailyReports||[], byRid={}, keys={};
    existing.forEach(function(x){ byRid[x.id]=x; keys[_eqrReportKey(x)]=true; });
    var addKeys={};
    for(var q=2;q<=dr.rowCount;q++){
      var rw=dr.getRow(q);
      var date=_eqrParseDate(rw.getCell(1));
      var f={a:_eqrCap(_eqrCellText(rw.getCell(2))),c:_eqrCap(_eqrCellText(rw.getCell(3))),h:_eqrCellText(rw.getCell(4)).trim(),
        w:_eqrCap(_eqrCellText(rw.getCell(5))),i:_eqrCap(_eqrCellText(rw.getCell(6))),p:_eqrCap(_eqrCellText(rw.getCell(7)))};
      var rid=_eqrCellText(rw.getCell(8)).trim();
      var anyText=f.a||f.c||f.h||f.w||f.i||f.p;
      if(date.blank&&!anyText) continue;
      if(date.blank||date.err){ plan.warnings.push('일일업무보고 '+q+'행: 일자가 없거나 형식이 올바르지 않아 건너뜀'); continue; }
      if(!(f.w||f.i||f.p)){ plan.warnings.push('일일업무보고 '+q+'행: 작업 내용·이슈·익일 계획이 모두 비어 있어 건너뜀'); continue; }
      var hc=''; if(f.h!==''){ var hn=parseInt(f.h,10); hc=(isNaN(hn)||hn<0||hn>99)?'':String(hn); }
      var rec={date:date.val,author:f.a,company:f.c,headcount:hc,work:f.w,issue:f.i,plan:f.p};
      if(rid){
        var ex=byRid[rid];
        if(!ex){ plan.skipped.push('일일업무보고 '+q+'행('+date.val+'): 사이트에서 삭제된 보고라 반영하지 않음'); continue; }
        var bb=base.reports[rid]||{d:ex.date||'',a:ex.author||'',c:ex.company||'',h:ex.headcount==null?'':String(ex.headcount),w:ex.work||'',i:ex.issue||'',p:ex.plan||''};
        var changed=bb.d!==rec.date||bb.a!==rec.author||bb.c!==rec.company||String(bb.h)!==String(rec.headcount)||_eqrCap(bb.w)!==rec.work||_eqrCap(bb.i)!==rec.issue||_eqrCap(bb.p)!==rec.plan;
        var same=ex.date===rec.date&&(ex.author||'')===rec.author&&(ex.company||'')===rec.company&&String(ex.headcount==null?'':ex.headcount)===String(rec.headcount)&&_eqrCap(ex.work||'')===rec.work&&_eqrCap(ex.issue||'')===rec.issue&&_eqrCap(ex.plan||'')===rec.plan;
        if(changed&&!same) plan.repUpdates.push({id:rid,rec:rec,before:ex});
      } else {
        var k=_eqrReportKey(rec);
        if(keys[k]||addKeys[k]){ plan.skipped.push('일일업무보고 '+q+'행('+date.val+'): 이미 같은 보고가 있어 반영하지 않음'); continue; }
        addKeys[k]=true; plan.repAdds.push(rec);
      }
    }
    if(existing.length+plan.repAdds.length>_EQR_MAX_REPORTS){ plan.fatal='일일보고가 호기당 최대 '+_EQR_MAX_REPORTS+'건을 넘습니다.'; return plan; }
  }
  return plan;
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
    if(!n) html+='<div style="font-size:12px;color:var(--tx-dim)">반영할 변경이 없습니다. (기준값과 같거나 이미 반영됨)</div>';
    if(p.cellChanges.length){
      html+='<div style="font-size:11px;font-weight:700;margin:6px 0 3px">진행현황 변경 '+p.cellChanges.length+'건</div><ul style="margin:0 0 4px 16px;padding:0;font-size:12px">';
      p.cellChanges.forEach(function(c){
        var line;
        if(c.kind==='date') line=c.to?('<b>'+_esc(c.name)+'</b>: 완료 처리 '+_eqrFmtD(c.to)+(c.from?' (이전 '+_eqrFmtD(c.from)+')':'')):('<b style="color:#d05050">'+_esc(c.name)+'</b>: <span style="color:#d05050">완료 취소</span> (이전 '+_eqrFmtD(c.from)+')');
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
      if(c.kind==='date'){ cell.percent=c.to?100:0; cell.doneDate=c.to||''; }
      else cell.note=c.to;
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
  setTimeout(function(){ alert('반영했습니다.\n진행현황 '+cellN+'건 · 일일보고 신규 '+addN+'건 · 수정 '+updN+'건'); },50);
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
  _touch(unit); saveData(); renderEquipGrid(); eqrOpenReports(unitId);
}
