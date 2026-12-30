/* ══════════════════════════════════════════
   설비 이관 6주 보장률 — coverage.js  (홈 대시보드 · 프로젝트 수정 창)
   기준 엑셀: "BU2 출하 전 6주 확보 보장률_20261225.xlsx"
   자체 저장 데이터는 없다. 프로젝트 관리(S.masterProjects)의 이관일·출하일과 일정 변경 이력(dateHist)으로
   매번 다시 계산하므로, 프로젝트를 등록·수정하면 보장률·알람·이력·차트가 따라 바뀐다.
══════════════════════════════════════════ */
var COV_SETUP=28, COV_VERIFY=7, COV_AGING=7, COV_NEED=COV_SETUP+COV_VERIFY+COV_AGING;
var COV_DELAY_A=14, COV_DELAY_B=28;
var COV_START='2027-03-01';          // 적용 시점: 이 날짜 이후 출하분이 집계 대상
var COV_PRE_START='2027-01-01';      // 27년 1~2월 출하분은 "적용 전"으로 따로 보여준다
var COV_BASE='2026-12-25';           // 일정 변경을 시각까지 기록하기 시작한 날. 이전 추이는 옮겨 적은 이력으로 되살린 추정
var COV_TREND_FROM='2026-07-01';
var COV_TARGET={ok:95,a:80};         // 보고서의 제안 목표
var COV_DUE_DAYS=42;                 // 필요 이관일이 이 안에 오면 알람
var COV_RECENT_DAYS=7;
var COV_PERIODS=[
  {k:'27년 3~4월',from:'2027-03-01'},{k:'27년 5~7월',from:'2027-05-01'},{k:'27년 8~9월',from:'2027-08-01'},
  {k:'27년 10~12월',from:'2027-10-01'},{k:'28년 이후',from:'2028-01-01'}
];
var _covAkm=true;                    // AKM 물량 포함 여부(엑셀의 "AKM 집계" 선택)
try{ _covAkm=localStorage.getItem('bu2_covAkm')!=='0'; }catch(e){}
var _covShortPre=false, _covHistAll=false;

/* 기종별 셋업 기간(BSM 실적 평균, 일). 실적이 없는 기종은 엑셀과 같이 유사 기종 값 */
function _covSetupDays(name){
  var n=String(name||'').toUpperCase();
  if(/QPM/.test(n)) return 89;
  if(/640/.test(n)) return 55;
  if(/500/.test(n)) return 63;
  if(/590|580|VRS|HL|LTV/.test(n)) return 72;
  if(/NBGA|NTV|CTV|BTV|SMTV/.test(n)) return 47;
  return null;
}
function _covDays(a,b){ return Math.round((pd(b)-pd(a))/86400000); }
function _covAddDays(iso,n){ var d=pd(iso); d.setDate(d.getDate()+n); return _homeIsoStr(d); }
function _covEndOf(iso){ return new Date(iso+'T23:59:59').getTime(); }
function _covMd(iso){ return iso?iso.slice(2).replace(/-/g,'.'):'-'; }
function _covPct(a,b){ return b?Math.round(a/b*1000)/10:0; }
function _covM3(){ return _kpiScope==='m3'; }
var COV_BEFORE='27년 3월 전';
function _covPeriods(){ return _covM3()?COV_PERIODS:[{k:COV_BEFORE}].concat(COV_PERIODS); }
function _covPeriodOf(ship){
  if(ship<COV_START) return _covM3()?null:COV_BEFORE;
  var k=null; COV_PERIODS.forEach(function(p){ if(ship>=p.from) k=p.k; });
  return k;
}
function _covInScope(mp){ return _covAkm||mp.customer!=='AKM'; }

/* T 시점에 등록돼 있던 일정: T 이후 첫 변경의 '바꾸기 전 값', 없으면 현재 값 */
function _covAt(mp,k,T,cur){
  var best=null;
  (mp.dateHist||[]).forEach(function(h){ if(h.k===k&&h.t>T&&(!best||h.t<best.t)) best=h; });
  return best&&best.from?best.from:cur;
}
/* T 시점(없으면 현재) 일정으로 판정한 설비 목록 */
function _covRows(T){
  var out=[], baseEnd=_covEndOf(COV_BASE);
  _mpActive().forEach(function(mp){
    if(mp.status==='완료'||!_covInScope(mp)) return;
    var t=_mpEffectiveTransferDate(mp)||'', s=_mpEffectiveShipDate(mp)||'';
    if(T){
      var made=_homeCreatedAt(mp);
      if(made&&made>T&&made>baseEnd) return;
      t=_covAt(mp,'transfer',T,t); s=_covAt(mp,'ship',T,s);
    }
    if(!s||!t||(_covM3()&&s<COV_PRE_START)) return;
    var gap=_covDays(t,s), sd=_covSetupDays(mp.projectName);
    out.push({mp:mp,t:t,s:s,gap:gap,g:gap-COV_NEED,bsm:sd===null?null:gap-(sd+COV_AGING),req:_covAddDays(s,-COV_NEED),period:_covPeriodOf(s)});
  });
  return out;
}
function _covStats(rows){
  var st={n:rows.length,ok:0,a:0,b:0,bn:0,bok:0,bda:0,bdb:0};
  rows.forEach(function(r){
    if(r.g>=0) st.ok++; if(r.g>=COV_DELAY_A) st.a++; if(r.g>=COV_DELAY_B) st.b++;
    if(r.bsm!==null){ st.bn++; if(r.bsm>=0) st.bok++; if(r.bsm>=COV_DELAY_A) st.bda++; if(r.bsm>=COV_DELAY_B) st.bdb++; }
  });
  st.pOk=_covPct(st.ok,st.n); st.pA=_covPct(st.a,st.n); st.pB=_covPct(st.b,st.n); st.pBsm=_covPct(st.bok,st.bn); st.pBsmA=_covPct(st.bda,st.bn); st.pBsmB=_covPct(st.bdb,st.bn);
  return st;
}
function _covTarget(rows){ return rows.filter(function(r){return r.period;}); }
function _covStatsAt(iso){ return _covStats(_covTarget(_covRows(iso>=_homeIsoStr(TODAY)?0:_covEndOf(iso)))); }

/* 일정 변경 이력 → 6주 판정에 영향을 준 사건. kind: new(확보→미달) rec(미달→확보) worse better add(새로 등록했는데 미달) */
function _covEvents(){
  var out=[], baseEnd=_covEndOf(COV_BASE);
  _mpActive().forEach(function(mp){
    if(mp.status==='완료'||!_covInScope(mp)) return;
    var groups={};
    (mp.dateHist||[]).forEach(function(h){ if(h.k==='transfer'||h.k==='ship') (groups[h.t]=groups[h.t]||[]).push(h); });
    var curT=_mpEffectiveTransferDate(mp)||'', curS=_mpEffectiveShipDate(mp)||'';
    Object.keys(groups).forEach(function(key){
      var T=Number(key), list=groups[key];
      var bt=_covAt(mp,'transfer',T-1,curT), bs=_covAt(mp,'ship',T-1,curS), at=_covAt(mp,'transfer',T,curT), as=_covAt(mp,'ship',T,curS);
      list.forEach(function(h){ if(h.k==='transfer'){bt=h.from||bt; at=h.to||at;} else {bs=h.from||bs; as=h.to||as;} });
      if(!bt||!bs||!at||!as||(_covM3()&&bs<COV_START&&as<COV_START)) return;
      var gb=_covDays(bt,bs)-COV_NEED, ga=_covDays(at,as)-COV_NEED;
      if(gb===ga) return;
      var kind=(gb>=0&&ga<0)?'new':(gb<0&&ga>=0)?'rec':(ga<gb?'worse':'better');
      out.push({t:T,u:list.some(function(h){return h.u;}),mp:mp,list:list,gb:gb,ga:ga,kind:kind});
    });
    var made=_homeCreatedAt(mp);
    var t0=made?_covAt(mp,'transfer',made,curT):'', s0=made?_covAt(mp,'ship',made,curS):'';
    if(made&&made>baseEnd&&t0&&s0&&(!_covM3()||s0>=COV_START)&&_covDays(t0,s0)<COV_NEED)
      out.push({t:made,u:false,mp:mp,list:[],gb:null,ga:_covDays(t0,s0)-COV_NEED,kind:'add'});
  });
  // 시점을 아는 것부터 최신순, '시점 미상'은 뒤에
  return out.sort(function(a,b){return (a.u?1:0)-(b.u?1:0)||b.t-a.t||a.ga-b.ga;});
}

var COV_KIND={'new':['bad','▼ 새 미달'],add:['bad','＋ 신규 미달'],worse:['warn','↘ 여유 감소'],rec:['good','▲ 확보 회복'],better:['good','↗ 여유 증가']};
function _covName(mp){ return (mp.customer||'-')+' · '+String(mp.projectName||'-').replace(/^i[SP]IS-/,'')+(mp.prodUnit?' '+String(mp.prodUnit).replace(/^생산\s*/,''):''); }
function _covOpenAttr(mp){ return ' onclick="openEditMasterProject(\''+_homeEscAttr(mp.id)+'\')" title="눌러서 프로젝트 열기"'; }
function _covTipAttr(tip){ return ' data-tip="'+_homeEscAttr(tip)+'" onmouseenter="_homeShowChartTip(this)" onmouseleave="_homeHideChartTipLater()"'; }

/* ── 알람 ── */
function _covAlarmsHtml(st,rows,events){
  var list=[], todayISO=_homeIsoStr(TODAY), since=TODAY.getTime()-COV_RECENT_DAYS*86400000;
  if(_covM3()&&st.pOk<COV_TARGET.ok) list.push(['bad','6주 보장률 '+st.pOk+'% — 목표 '+COV_TARGET.ok+'%에 '+Math.round((COV_TARGET.ok-st.pOk)*10)/10+'%p 부족']);
  if(_covM3()&&st.pA<COV_TARGET.a) list.push(['warn','이관이 2주 밀리면 '+st.pA+'% — 목표 '+COV_TARGET.a+'% 미만']);
  var recent=events.filter(function(e){return !e.u&&e.t>=since;});
  var names=function(arr){
    var seen={}, n=[]; arr.forEach(function(e){ if(!seen[e.mp.id]){seen[e.mp.id]=1; n.push(e.mp);} });
    return {n:n.length,text:n.slice(0,3).map(_covName).join(', ')+(n.length>3?' 외 '+(n.length-3)+'대':''),all:n.map(_covName).join('\n')};
  };
  // 지금 상태 기준: 최근에 새로 미달이 됐고 아직 미달인 설비 / 최근 회복해 지금도 확보인 설비
  var shortNow={}; rows.forEach(function(r){ if(r.g<0) shortNow[r.mp.id]=1; });
  var nw=names(recent.filter(function(e){return (e.kind==='new'||e.kind==='add')&&shortNow[e.mp.id];}));
  var rc=names(recent.filter(function(e){return e.kind==='rec'&&!shortNow[e.mp.id];}));
  if(nw.n) list.push(['bad','최근 '+COV_RECENT_DAYS+'일 새로 미달 '+nw.n+'대 — '+nw.text,nw.all]);
  if(rc.n) list.push(['good','최근 '+COV_RECENT_DAYS+'일 확보 회복 '+rc.n+'대 — '+rc.text,rc.all]);
  var short=rows.filter(function(r){return r.g<0&&r.s>=todayISO;}).sort(function(a,b){return a.req<b.req?-1:1;});
  var line=function(r){return _covName(r.mp)+' (필요 이관 '+_covMd(r.req)+', '+(-r.g)+'일 부족)';};
  var passed=short.filter(function(r){return r.req<todayISO;}), due=short.filter(function(r){return r.req>=todayISO&&_covDays(todayISO,r.req)<=COV_DUE_DAYS;});
  if(passed.length) list.push(['warn','필요 이관일이 이미 지난 미달 설비 '+passed.length+'대'+(_covM3()?' (27년 1~2월 적용 전 포함)':'')+' — 이관·출하일 협의 필요',passed.map(line).join('\n')]);
  if(due.length) list.push(['warn','필요 이관일이 '+(COV_DUE_DAYS/7)+'주 안에 오는 미달 설비 '+due.length+'대 — 가장 빠른 날 '+_covMd(due[0].req),due.map(line).join('\n')]);
  if(!list.length) list.push(['good',_covM3()?'알람 없음 — 목표를 달성 중입니다':'알람 없음']);
  var icon={bad:'🔴',warn:'🟡',good:'🟢'};
  return '<div class="cov-alarms">'+list.map(function(a){
    return '<div class="cov-alarm '+a[0]+'"'+(a[2]?_covTipAttr(a[2])+' data-tip-big':'')+'><span aria-hidden="true">'+icon[a[0]]+'</span><span>'+_esc(a[1])+(a[2]?' <i>ⓘ</i>':'')+'</span></div>';
  }).join('')+'</div>';
}

/* ── 요약 타일: 현재 일정 기준 값만 (현재 · 2주 지연 · 4주 지연) × (6주 기준 · BSM 실적 기준) ── */
function _covTilesHtml(st,rows){
  var tile=function(label,pct,ok,n,target){
    return '<div class="cov-tile'+(target&&pct<target?' under':'')+'"><div class="cov-tile-l">'+label+'</div>'
      +'<div class="cov-tile-v">'+pct+'<small>%</small></div>'
      +'<div class="cov-tile-s">'+ok+' / '+n+'대'+(target?' · 목표 '+target+'%':'')+'</div></div>';
  };
  var row=function(title,cards){ return '<p class="cov-tiles-h">'+title+'</p><div class="cov-tiles">'+cards+'</div>'; };
  // BSM 기준은 기종마다 필요 일수가 달라, 집계 대상 설비의 평균을 제목에 적고 기종별 일수를 아래에 보여준다
  var needs=rows.filter(function(r){return r.bsm!==null;}).map(function(r){return r.gap-r.bsm;});
  var avg=needs.length?Math.round(needs.reduce(function(a,b){return a+b;},0)/needs.length):0;
  var byModel='<p class="cov-basis">기종별 필요 일수 (BSM 셋업 실적 + 에이징 '+COV_AGING+'일) — QPM 96일 · 590·580·VRS·HL·LTV 79일 · 500S 70일 · 640HX 62일 · NBGA·NTV·CTV·BTV 54일'
    +' <small>(590·LTV·640·QPM·NTV는 자기 실적, 나머지는 유사 기종 값)</small></p>';
  return row('6주 기준 ('+COV_NEED+'일)',
      tile('현재 일정',st.pOk,st.ok,st.n,_covM3()?COV_TARGET.ok:0)+tile('이관 2주 지연 대비',st.pA,st.a,st.n,_covM3()?COV_TARGET.a:0)+tile('이관 4주 지연 대비',st.pB,st.b,st.n,0))
    +row('BSM 셋업 실적 기준 (평균 '+avg+'일)',
      tile('현재 일정',st.pBsm,st.bok,st.bn,0)+tile('이관 2주 지연 대비',st.pBsmA,st.bda,st.bn,0)+tile('이관 4주 지연 대비',st.pBsmB,st.bdb,st.bn,0))+byModel;
}

var COV_SERIES=[['pOk','6주 기준','var(--cov-s1)'],['pA','2주 지연','var(--cov-s3)'],['pBsm','BSM 실적 기준','var(--cov-s2)']];
function _covLegendHtml(){
  return '<div class="cov-legend">'+COV_SERIES.map(function(s){return '<span><b style="background:'+s[2]+'"></b>'+s[1]+'</span>';}).join('')+'</div>';
}

/* ── 출하 시기별 막대 + 표 ── */
function _covPeriodData(rows){
  return _covPeriods().map(function(p){ return {k:p.k,st:_covStats(rows.filter(function(r){return r.period===p.k;}))}; });
}
function _covBarHtml(data){
  var W=560,H=210,L=34,R=6,T=16,B=24,ih=H-T-B,gw=(W-L-R)/data.length,bw=Math.min(24,(gw-18)/3);
  var y=function(v){return T+ih*(1-v/100);};
  var svg='';
  [0,50,100].forEach(function(v){ svg+='<line class="cov-grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text class="cov-axis" x="'+(L-6)+'" y="'+(y(v)+3)+'" text-anchor="end">'+v+'%</text>'; });
  data.forEach(function(d,i){
    var x0=L+gw*i+(gw-(bw*3+4))/2;
    var tip=d.k+' ('+d.st.n+'대)\n6주 기준 '+d.st.pOk+'% ('+d.st.ok+'대)\n2주 지연 '+d.st.pA+'% ('+d.st.a+'대)\nBSM 실적 기준 '+d.st.pBsm+'% ('+d.st.bok+'대)';
    if(d.st.n) COV_SERIES.forEach(function(s,j){
      var v=d.st[s[0]], x=x0+j*(bw+2), h=Math.max(ih*v/100,1.5), top=T+ih-h, r=Math.min(4,h,bw/2);
      svg+='<path fill="'+s[2]+'" d="M'+x+' '+(T+ih)+'V'+(top+r)+'Q'+x+' '+top+' '+(x+r)+' '+top+'H'+(x+bw-r)+'Q'+(x+bw)+' '+top+' '+(x+bw)+' '+(top+r)+'V'+(T+ih)+'Z"/>';
      if(j===0) svg+='<text class="cov-val" x="'+(x+bw/2)+'" y="'+(top-4)+'" text-anchor="middle">'+Math.round(v)+'</text>';
    });
    svg+='<text class="cov-axis" x="'+(L+gw*i+gw/2)+'" y="'+(H-7)+'" text-anchor="middle">'+d.k+'</text>';
    svg+='<rect x="'+(L+gw*i)+'" y="'+T+'" width="'+gw+'" height="'+ih+'" fill="transparent"'+_covTipAttr(tip)+'/>';
  });
  return '<svg class="cov-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="출하 시기별 보장률 막대 그래프">'+svg+'</svg>';
}
function _covPeriodTableHtml(data,total,pre){
  var cell=function(n,p,cnt){ return '<td>'+(cnt?'<b class="'+(p<80?'bad':p<95?'warn':'good')+'">'+p+'%</b> <small>'+n+'</small>':'-')+'</td>'; };
  var tr=function(k,st,cls){ return '<tr class="'+(cls||'')+'"><td>'+k+'</td><td>'+st.n+'</td>'+cell(st.ok,st.pOk,st.n)+cell(st.a,st.pA,st.n)+cell(st.b,st.pB,st.n)+cell(st.bok,st.pBsm,st.bn)+'</tr>'; };
  return '<div class="cov-scroll"><table class="cov-t"><thead><tr><th>출하 시기</th><th>대수</th><th>6주 확보</th><th>2주 지연</th><th>4주 지연</th><th>BSM 기준</th></tr></thead><tbody>'
    +data.map(function(d){return tr(d.k,d.st);}).join('')+tr('합계',total,'sum')+(pre?tr('27년 1~2월 (적용 전)',pre,'pre'):'')+'</tbody></table></div>';
}

/* ── 추이 ── */
function _covTrendData(){
  var todayISO=_homeIsoStr(TODAY), dates=[];
  for(var d=todayISO;d>=COV_TREND_FROM;d=_covAddDays(d,-7)) dates.unshift(d);
  if(COV_BASE<todayISO&&dates.indexOf(COV_BASE)<0){ dates.push(COV_BASE); dates.sort(); }
  return dates.map(function(iso){ return {d:iso,st:_covStatsAt(iso)}; });
}
function _covTrendHtml(data){
  if(data.length<2) return '<div class="home-empty">추이를 그릴 데이터가 아직 없습니다.</div>';
  var W=560,H=210,L=34,R=40,T=10,B=24,iw=W-L-R,ih=H-T-B;
  var min=Math.min.apply(null,data.map(function(p){return Math.min(p.st.pOk,p.st.pA,p.st.pBsm);}));
  var lo=Math.max(0,Math.floor((min-5)/20)*20);
  var x0=pd(data[0].d).getTime(), x1=pd(data[data.length-1].d).getTime();
  var x=function(iso){return L+iw*(pd(iso).getTime()-x0)/(x1-x0);};
  var y=function(v){return T+ih*(1-(v-lo)/(100-lo));};
  var svg='';
  for(var v=lo;v<=100;v+=20) svg+='<line class="cov-grid" x1="'+L+'" x2="'+(L+iw)+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text class="cov-axis" x="'+(L-6)+'" y="'+(y(v)+3)+'" text-anchor="end">'+v+'%</text>';
  if(_covM3()) svg+='<line class="cov-target" x1="'+L+'" x2="'+(L+iw)+'" y1="'+y(COV_TARGET.ok)+'" y2="'+y(COV_TARGET.ok)+'"/><text class="cov-axis" x="'+(L+4)+'" y="'+(y(COV_TARGET.ok)+12)+'">목표 '+COV_TARGET.ok+'%</text>';
  var lastM='';
  data.forEach(function(p){ var m=p.d.slice(0,7); if(m!==lastM){ lastM=m; var tx=x(p.d); if(tx<L+iw-14) svg+='<text class="cov-axis" x="'+tx+'" y="'+(H-7)+'">'+Number(m.slice(5))+'월</text>'; } });
  var ends=[];
  COV_SERIES.forEach(function(s){
    var path=function(pts){ return pts.map(function(p,i){return (i?'L':'M')+x(p.d).toFixed(1)+' '+y(p.st[s[0]]).toFixed(1);}).join(''); };
    var est=data.filter(function(p){return p.d<=COV_BASE;}), real=data.filter(function(p){return p.d>=COV_BASE;});
    if(est.length>1) svg+='<path class="cov-line est" stroke="'+s[2]+'" d="'+path(est)+'"/>';
    if(real.length>1) svg+='<path class="cov-line" stroke="'+s[2]+'" d="'+path(real)+'"/>';
    var last=data[data.length-1];
    svg+='<circle cx="'+x(last.d)+'" cy="'+y(last.st[s[0]])+'" r="4" fill="'+s[2]+'" stroke="var(--bg-panel)" stroke-width="2"/>';
    ends.push({y:y(last.st[s[0]]),v:last.st[s[0]]});
  });
  ends.sort(function(a,b){return a.y-b.y;}).forEach(function(e,i,a){ if(i&&e.y-a[i-1].y<11) e.y=a[i-1].y+11; svg+='<text class="cov-val" x="'+(L+iw+8)+'" y="'+(e.y+3)+'">'+Math.round(e.v)+'%</text>'; });
  data.forEach(function(p,i){
    var cx=x(p.d), a=i?(cx+x(data[i-1].d))/2:L, b=i<data.length-1?(cx+x(data[i+1].d))/2:L+iw+6;
    var tip=p.d+(p.d<COV_BASE?' (추정)':'')+'\n6주 기준 '+p.st.pOk+'% ('+p.st.ok+'/'+p.st.n+'대)\n2주 지연 '+p.st.pA+'%\nBSM 실적 기준 '+p.st.pBsm+'%';
    svg+='<g class="cov-hit"><line class="cov-cross" x1="'+cx+'" x2="'+cx+'" y1="'+T+'" y2="'+(T+ih)+'"/><rect x="'+a+'" y="'+T+'" width="'+(b-a)+'" height="'+ih+'" fill="transparent"'+_covTipAttr(tip)+'/></g>';
  });
  return '<svg class="cov-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="보장률 추이 선 그래프">'+svg+'</svg>';
}

/* ── 미달 설비 ── */
function _covShortHtml(rows){
  var todayISO=_homeIsoStr(TODAY);
  var list=rows.filter(function(r){return r.g<0&&(_covShortPre||r.period)&&r.s>=todayISO;}).sort(function(a,b){return a.req<b.req?-1:a.req>b.req?1:a.g-b.g;});
  var body=list.length?list.map(function(r){
    var left=_covDays(todayISO,r.req);
    var dd=left<0?'<span class="cov-badge bad">지남 '+(-left)+'일</span>':'<span class="cov-badge '+(left<=COV_DUE_DAYS?'warn':'')+'">D-'+left+'</span>';
    return '<tr class="cov-click"'+_covOpenAttr(r.mp)+'><td>'+_covMd(r.req)+' '+dd+'</td><td class="cov-ell">'+_esc(_covName(r.mp))+'</td><td>'+_covMd(r.t)+' → '+_covMd(r.s)+'</td><td><b class="bad">'+r.g+'일</b></td></tr>';
  }).join(''):'<tr><td colspan="4" class="home-empty">미달 설비가 없습니다.</td></tr>';
  return '<div class="cov-head"><p class="home-card-h">6주 미달 설비 '+list.length+'대</p>'
    +(_covM3()?'<button class="home-eng-btn'+(_covShortPre?' on':'')+'" onclick="covToggleShortPre()">27년 1~2월 포함</button>':'')+'</div>'
    +'<p class="home-hint">필요 이관일(출하일 − '+COV_NEED+'일)이 빠른 순 · 출하일이 지난 설비는 제외. 누르면 프로젝트가 열립니다.</p>'
    +'<div class="cov-scroll tall"><table class="cov-t"><thead><tr><th>필요 이관일</th><th>설비</th><th>이관 → 출하</th><th>부족</th></tr></thead><tbody>'+body+'</tbody></table></div>';
}

/* ── 변동 이력 ── */
function _covHistHtml(events){
  var list=_covHistAll?events:events.filter(function(e){return e.kind==='new'||e.kind==='rec'||e.kind==='add';});
  var shown=list.slice(0,100);
  var body=shown.length?shown.map(function(e){
    var d=new Date(e.t), when=e.u?'시점 미상':_covMd(_homeIsoStr(d)), k=COV_KIND[e.kind];
    var chg=e.list.length?e.list.map(function(h){return (h.k==='transfer'?'이관 ':'출하 ')+_covMd(h.from)+' → '+_covMd(h.to);}).join(', '):'신규 등록';
    var why=e.list.map(function(h){return h.why||'';}).filter(Boolean)[0]||'';
    return '<tr class="cov-click"'+_covOpenAttr(e.mp)+'><td>'+when+'<span class="cov-kind"><span class="cov-badge '+k[0]+'">'+k[1]+'</span></span></td>'
      +'<td class="cov-wrap"><b>'+_esc(_covName(e.mp))+'</b><small class="cov-why">'+chg+(why?' · '+_esc(why):'')+'</small></td>'
      +'<td>'+(e.gb===null?'':(e.gb>0?'+':'')+e.gb+' → ')+'<b class="'+(e.ga<0?'bad':'good')+'">'+(e.ga>0?'+':'')+e.ga+'일</b></td></tr>';
  }).join(''):'<tr><td colspan="3" class="home-empty">기록된 변동이 없습니다.</td></tr>';
  return '<div class="cov-head"><p class="home-card-h">보장률 변동 이력 '+list.length+'건</p><div>'
    +'<button class="home-eng-btn'+(!_covHistAll?' on':'')+'" onclick="covSetHistAll(false)">판정 바뀐 것</button> '
    +'<button class="home-eng-btn'+(_covHistAll?' on':'')+'" onclick="covSetHistAll(true)">전체 변동</button></div></div>'
    +'<p class="home-hint">이관일·출하일이 바뀌어 여유 일수가 달라진 기록 (여유 = 이관→출하 − '+COV_NEED+'일)'+(list.length>shown.length?' · 최근 '+shown.length+'건 표시':'')+'</p>'
    +'<div class="cov-scroll tall"><table class="cov-t"><thead><tr><th>날짜 · 구분</th><th>설비 · 변경 내용</th><th>여유</th></tr></thead><tbody>'+body+'</tbody></table></div>';
}

function _covInnerHtml(){
  var rows=_covRows(0), tgt=_covTarget(rows);
  var head='<div class="cov-head cov-main"><h3 class="cov-title">⏱ ① 안정화 기간 확보율 — 설비 이관 6주 보장률</h3><div>'
    +'<button class="home-eng-btn'+(_covAkm?' on':'')+'" onclick="covSetAkm(true)">AKM 포함</button> '
    +'<button class="home-eng-btn'+(!_covAkm?' on':'')+'" onclick="covSetAkm(false)">AKM 제외</button></div></div>'
    +'<p class="home-hint cov-desc">이관일부터 출하일까지 '+COV_NEED+'일(셋업 '+(COV_SETUP/7)+'주 + 검증 '+(COV_VERIFY/7)+'주 + 에이징 '+(COV_AGING/7)+'주) 이상인 설비의 비율 · '+(_covM3()?'27년 3월 이후 출하분':'출하 시기 전체')+' · 완료 설비 제외 · 프로젝트 관리의 이관일·출하일로 자동 계산</p>';
  if(!tgt.length) return head+'<div class="home-empty">집계할 프로젝트가 없습니다.</div>';
  var st=_covStats(tgt), events=_covEvents(), pdata=_covPeriodData(tgt), pre=_covM3()?_covStats(rows.filter(function(r){return !r.period;})):null;
  return head
    // 넓은 화면: 알람은 왼쪽, 수치는 오른쪽 (좁으면 위아래)
    +'<div class="cov-top">'+_covAlarmsHtml(st,rows,events)+'<div class="cov-nums">'+_covTilesHtml(st,tgt)+'</div></div>'
    +'<div class="home-grid2">'
      +'<div class="home-card"><p class="home-card-h">출하 시기별 보장률</p>'+_covLegendHtml()+_covBarHtml(pdata)+_covPeriodTableHtml(pdata,st,pre)+'</div>'
      +'<div class="home-card"><p class="home-card-h">보장률 추이 (주 단위)</p>'+_covLegendHtml()+_covTrendHtml(_covTrendData())
        +'<p class="cov-note">점선('+_covMd(COV_BASE)+' 이전)은 지금 등록된 설비에 당시 일정(일정 변경 이력)을 넣어 되살린 추정치이고, 이후는 실선입니다. 이력이 없는 과거 변경은 반영되지 않습니다.</p></div>'
    +'</div>'
    +'<div class="home-grid2">'
      +'<div class="home-card">'+_covShortHtml(rows)+'</div>'
      +'<div class="home-card">'+_covHistHtml(events)+'</div>'
    +'</div>';
}
function _covSectionHtml(){ return '<section class="cov" id="covSection">'+_covInnerHtml()+'</section>'; }
function _covRefresh(){
  var el=document.getElementById('covSection'); if(el){ _homeHideChartTip(); el.innerHTML=_covInnerHtml(); }
  var k=document.getElementById('kpiSection'); if(k) k.innerHTML=_kpiInnerHtml();
}

/* ── 3대 품질 지표 (2026-12-25) ──
   ① 안정화 기간 확보율 = 6주 보장률  ② 출하 기준 통과율 = 1주일 에이징 완료 후 출하(HQ 설비 셋업 진행률)
   ③ 출하 후 셋업 완료율 = 출하 설비 중 완료(양산 시작) 비율과 출하→양산 시작 평균 일수(프로젝트 관리) */
/* ②·③의 대상 = 지금 셋업 중인 설비(출하 전 셋업(HQ) · 출하 후 셋업(Field)) + 양산 시작일을 넣은 설비.
   양산 시작일 없이 이미 '완료'인 프로젝트는 대상에서 뺀다 (2026-12-25 사용자 결정) */
/* 지표 구분: 'all' = 전체, 'm3' = 27년 3월 1일 이후 출하분(1주일 에이징 전 설비 적용 시점). 둘 다 완료 설비 제외 */
var _kpiScope='all';
try{ if(localStorage.getItem('bu2_kpiScope')==='m3') _kpiScope='m3'; }catch(e){}
function kpiSetScope(v){
  _kpiScope=v; try{localStorage.setItem('bu2_kpiScope',v);}catch(e){}
  _covRefresh();
}
function _kpiShipInScope(mp){ return _kpiScope!=='m3'||(_mpEffectiveShipDate(mp)||'')>=COV_START; }
function _kpiCohort(){
  var st={list:[],hq:0,field:0,oldDone:0};
  _mpActive().forEach(function(mp){
    if(!_kpiShipInScope(mp)) return;
    if(mp.status!=='완료'&&mp.status!=='진행중') return;
    if(mp.massProdDate){ st.list.push(mp); return; }
    if(mp.status==='완료'){ st.oldDone++; return; }
    var e=_mpEffectiveStatus(mp);
    if(e==='셋업(HQ)'){ st.list.push(mp); st.hq++; }
    else if(e==='셋업(Field)'){ st.list.push(mp); st.field++; }
  });
  return st;
}
function _kpiAgingStats(co){
  var st={n:co.list.length,ok:0,noUnit:0}, byMp={};
  (S.equipUnits||[]).forEach(function(u){ if(u.mpId) byMp[u.mpId]=u; });
  co.list.forEach(function(mp){
    var u=byMp[mp.id];
    if(!u){ st.noUnit++; return; }
    if(_eqAgingDone(_eqCellOf(u,_EQ_AGING_ID))) st.ok++;
  });
  return st;
}
function _kpiFieldStats(co){
  var st={n:0,done:0,days:0,dn:0};   // 대상 = 출하한 설비(출하 후 셋업 중 + 양산 시작). 출하 전 셋업은 출하한 뒤에 들어온다
  co.list.forEach(function(mp){
    if(!mp.massProdDate){ if(_mpEffectiveStatus(mp)==='셋업(Field)') st.n++; return; }
    st.n++; st.done++;
    var ship=_mpEffectiveShipDate(mp);
    if(ship){ st.dn++; st.days+=_covDays(ship,mp.massProdDate); }
  });
  return st;
}
function _kpiCard(title,ok,n,count,desc,sub){
  return '<div class="home-card kpi-card"><p class="home-card-h">'+title+'</p>'
    +'<div class="kpi-val">'+(n?_covPct(ok,n)+'<small>%</small>':'—')+'</div>'
    +'<div class="kpi-count">'+count+'</div><p class="kpi-desc">'+desc+'</p><p class="kpi-sub">'+sub+'</p></div>';
}
function _kpiInnerHtml(){
  var m3=_kpiScope==='m3';
  var cv=_covStats(_covTarget(_covRows(0))), co=_kpiCohort(), ag=_kpiAgingStats(co), fd=_kpiFieldStats(co);
  var planned=m3?_mpActive().filter(function(mp){ return mp.status!=='완료'&&_kpiShipInScope(mp); }).length:0;
  var scope=m3?'3월 이후 출하 예정 '+planned+'대 중 셋업 진입 '+ag.n+'대'
    :'출하 전 셋업 '+co.hq+'대 · 출하 후 셋업 '+co.field+'대 · 기존 완료 '+co.oldDone+'대 제외';
  var none='셋업에 들어간 설비가 아직 없습니다';
  function btn(v,label){ return '<button class="home-eng-btn'+(_kpiScope===v?' on':'')+'" onclick="kpiSetScope(\''+v+'\')">'+label+'</button>'; }
  return '<div class="cov-head cov-main"><h3 class="cov-title">📌 3대 품질 지표</h3><div>'+btn('all','전체')+' '+btn('m3','27년 3월 기준')+'</div></div>'
    +'<p class="home-hint cov-desc">'+(m3?'27년 3월 1일 이후 출하분(1주일 에이징 전 설비 적용 시점)':'출하 시기와 관계없이 전체')+' · 완료 설비 제외</p>'
    +'<div class="kpi-row">'
    +_kpiCard('① 안정화 기간 확보율',cv.ok,cv.n,
      '확보 <b>'+cv.ok+'</b> / 대상 '+cv.n+'대'+(m3?' · 목표 '+COV_TARGET.ok+'%':''),
      '이관일→출하일 '+COV_NEED+'일 이상 확보한 설비'+(_covAkm?'':' · AKM 제외'),
      '프로젝트 관리의 이관일·출하일로 계산')
    +_kpiCard('② 출하 기준 통과율',ag.ok,ag.n,
      ag.n?'통과 <b>'+ag.ok+'</b> / 대상 '+ag.n+'대':none,
      '셋업 중인 설비(출하 전·후) 중 1주일 에이징('+_EQ_AGING_DAYS+'일 이상)을 완료한 비율 · HQ 설비 셋업 진행률의 「1주일 에이징」 칸 기준',
      scope+(ag.noUnit?' · HQ 진행률에 호기가 없는 '+ag.noUnit+'대 포함':''))
    +_kpiCard('③ 출하 후 셋업 완료율',fd.done,fd.n,
      fd.n?'양산 시작 <b>'+fd.done+'</b> / 대상 '+fd.n+'대 · 셋업 기간 '+(fd.dn?'평균 <b>'+Math.round(fd.days/fd.dn*10)/10+'</b>일':'—'):'출하한 설비가 아직 없습니다',
      '출하한 설비 중 양산을 시작한 비율 · 셋업 기간 = 출하일→양산 시작일',
      m3?'3월 이후 출하 예정 '+planned+'대 중 출하 '+fd.n+'대'
        :'출하 후 셋업 중 '+co.field+'대 · 양산 시작 '+fd.done+'대 · 기존 완료 '+co.oldDone+'대 제외 · 출하 전 셋업 '+co.hq+'대는 출하한 뒤 포함')
    +'</div>';
}
function _kpiHtml(){ return '<section class="cov" id="kpiSection">'+_kpiInnerHtml()+'</section>'; }
function covSetAkm(on){ _covAkm=on; try{localStorage.setItem('bu2_covAkm',on?'1':'0');}catch(e){} _covRefresh(); }
function covToggleShortPre(){ _covShortPre=!_covShortPre; _covRefresh(); }
function covSetHistAll(v){ _covHistAll=v; _covRefresh(); }

/* 프로젝트 수정 창의 '일정' 아래 한 줄 판정(저장된 값 기준) */
function _covModalHtml(mp){
  var t=_mpEffectiveTransferDate(mp), s=_mpEffectiveShipDate(mp);
  if(!t||!s||s<COV_PRE_START) return '';
  var g=_covDays(t,s)-COV_NEED;
  return '<div class="mp-hint"><b style="color:'+(g<0?'#e05a5a':'#4aaa70')+'">6주 확보 판정: '+(g<0?'미달 '+(-g)+'일 부족':'확보 (여유 '+g+'일)')+'</b> · 이관→출하 '+(g+COV_NEED)+'일 · 필요 이관일 '+_covAddDays(s,-COV_NEED)+(s<COV_START?' · 27년 3월 전 출하(집계 적용 전)':'')+'</div>';
}
