import {fresh,games,phases,days,pad,sourceText,evaluate,validScore} from './engine.js';
const $=id=>document.getElementById(id);
let state=fresh(),credential='',loaded=false,saving=false,reading=false;
let model,selected=0,editRev=0,hits=[];
const refereeEntry=new URLSearchParams(location.search).get('referee')==='1';
const authed=()=>refereeEntry&&!!credential;
const note=msg=>{$('sync').textContent=msg};
const normalStatus=()=>state.updatedAt?'已同步 · 最近发布 '+new Date(state.updatedAt).toLocaleTimeString('zh-CN',{hour12:false}):'已连接 · 等待裁判发布名单与比分';
function updateRole(){
 document.body.dataset.role=authed()?'referee':'viewer';
 $('loginBtn').hidden=!refereeEntry||authed();$('logoutBtn').hidden=!authed();
 $('modeTitle').textContent=authed()?'裁判工作台':'赛事直播';
 $('importBtn').hidden=!authed()||!loaded||state.rev!==0;
}
function install(remote){
 if(loaded&&remote.rev<state.rev)return;
 const changed=!loaded||remote.rev!==state.rev;
 state=remote;loaded=true;updateRole();
 $('board').hidden=false;
 if(changed){
   render();
   if(!authed()&&$('match').open)openMatch(selected);
 }
}
async function refresh(){
 if(reading||saving)return;
 reading=true;
 try{
  const response=await fetch('/api/state',{cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error();
  const remote=await response.json();
  if(remote.version!==1||!Array.isArray(remote.names)||typeof remote.rev!=='number')throw Error();
  install(remote);
  if(!saving)note(normalStatus());
 }catch{if(!saving)note(loaded?'连接中断 · 当前显示上次对阵，稍后自动重连':'正在等待连接赛事服务，稍后自动重试')}
 finally{reading=false}
}
async function commit(next){
 if(!authed()||!loaded||saving)return false;
 saving=true;note('正在发布…');
 try{
  const response=await fetch('/api/state',{method:'PUT',cache:'no-store',
   headers:{Authorization:'Bearer '+encodeURIComponent(credential),'Content-Type':'application/json'},
   body:JSON.stringify({rev:next.rev,names:next.names,records:next.records}),signal:AbortSignal.timeout(15000)});
  if(!response.ok){
    const data=await response.json();
    if(response.status===401){credential='';updateRole();document.querySelectorAll('dialog[open]').forEach(d=>d.close());render()}
    throw Error(data.error||'未能发布，请核对后重试。');
  }
  install(await response.json());note('已发布 · '+normalStatus());return true;
 }catch(err){alert(err.message||'网络异常，请检查最新比分后重试。');return false}
 finally{saving=false;refresh()}
}
$('loginBtn').onclick=()=>{$('loginError').textContent='';$('loginDialog').showModal();$('secret').focus()};
$('loginForm').onsubmit=async e=>{
 e.preventDefault();const field=$('secret');const value=field.value;
 try{const r=await fetch('/api/referee',{method:'POST',headers:{Authorization:'Bearer '+encodeURIComponent(value)},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('登录失败，请核对裁判口令。');
 credential=value;field.value='';$('loginDialog').close();updateRole();if(loaded)render();tab('desk');await refresh();
 }catch(err){$('loginError').textContent=err.message}
};
$('logoutBtn').onclick=()=>{credential='';updateRole();render();tab('map')};
$('shareBtn').onclick=async()=>{const url=location.origin+'/';try{await navigator.clipboard.writeText(url);note('观赛链接已复制')}catch{prompt('复制观赛链接',url)}};
$('importBtn').onclick=()=>{$('importText').value='';$('importError').textContent='';$('importDialog').showModal()};
$('importForm').onsubmit=async e=>{
 e.preventDefault();if(!authed()||state.rev!==0)return;
 try{const data=JSON.parse($('importText').value);if(!Array.isArray(data.names)||data.names.length!==30||!data.records)throw Error();
 if(await commit({...state,names:data.names,records:data.records}))$('importDialog').close();
 }catch{$('importError').textContent='请粘贴旧工作台完整的比赛记录 JSON。'}
};
const st={ready:'待开赛',done:'已完赛',wait:'待对手',bye:'自动晋级',off:'无需加赛',conditional:'条件加赛'};
const pname=(n,fallback)=>n===null?fallback:n===0?'轮空':state.names[n-1];
function node(tag,cls,str){const e=document.createElement(tag);if(cls)e.className=cls;if(str!==undefined)e.textContent=str;return e}
function render(){
 model=evaluate(state.records);const completed=model.filter(m=>m?.status==='done').length;const ready=model.filter(m=>m?.status==='ready').length;
 const stats=$('stats');stats.replaceChildren();
 for(const [v,t] of [['30','参赛选手'],['2','首轮轮空'],[completed,'已完赛场次'],[ready,'当前可录分']]){const e=node('div','stat');e.append(node('b','',v),node('small','',t));stats.append(e)}
 const finish=model[63].status==='done'?model[63]:model[63].status==='off'?model[62]:null;
 $('places').textContent=[finish?'冠军　'+pname(finish.win):'',finish?'亚军　'+pname(finish.lose):'',model[61].status==='done'?'季军　'+pname(model[61].lose):'',model[60].status==='done'?'第四名　'+pname(model[60].lose):''].filter(Boolean).join('　　 ');
 renderCards();if(!$('map').hidden)drawChart();
}
function renderCards(){
 const target=$('cards');target.replaceChildren();for(const g of games.slice(1)){
  const m=model[g.id];if($('round').value!=='all'&&!phases[+$('round').value].ids.includes(g.id))continue;if($('status').value!=='all'&&$('status').value!==m.status)continue;
  const e=node('button','card '+m.status);e.type='button';const cap=node('div','cap');cap.append(node('span','','#'+pad(g.id)+'　'+g.group.title),node('span','',st[m.status]));e.append(cap);
  m.slots.forEach((s,j)=>{const t=node('div','team'+(m.win&&s===m.win?' win':''));t.append(node('span','',pname(s,sourceText(g.src[j]))),node('b','',m.score?m.score[j]:'—'));e.append(t)});
  const ft=node('div','foot');ft.append(node('span','','抢'+g.race),node('span','',m.status==='ready'&&authed()?'录入比分 ↗':'查看场次 ↗'));e.append(ft);e.onclick=()=>openMatch(g.id);target.append(e);
 }if(!target.children.length)target.append(node('p','empty','当前筛选下没有场次。'))
}
function destination(id,type){return games.slice(1,63).filter(g=>g.src.some(s=>s[type]===id)).map(g=>'#'+pad(g.id)).join('、')}
function openMatch(id){
 selected=id;editRev=state.rev;const g=games[id],m=model[id],can=authed()&&['ready','done'].includes(m.status);
 $('mTitle').textContent='#'+pad(id)+'　'+g.group.title;$('mInfo').textContent=st[m.status]+'　·　抢'+g.race+'　·　先赢'+g.race+'局者胜';
 const fields=$('scoreFields');fields.replaceChildren();m.slots.forEach((s,i)=>{const label=node('div','scoreRow');
 const who=node('span','playerName');const name=node('b','',pname(s,sourceText(g.src[i])));name.id='matchName'+i;who.append(name);
 if(s>0&&authed()){const rename=node('button','link rename','改名');rename.type='button';rename.setAttribute('aria-label','修改'+pname(s)+'的姓名');rename.onclick=e=>{e.preventDefault();openPlayerEditor(s)};who.append(rename)}
 label.append(who);const inp=node('input');inp.type='number';inp.step='1';inp.min=0;inp.max=g.race;inp.required=true;inp.disabled=!can;inp.id='val'+i;inp.setAttribute('aria-labelledby','matchName'+i);inp.value=m.score?.[i]??'';inp.placeholder='局数';label.append(inp);fields.append(label)});
 $('route').textContent=id>=62?'胜者组冠军赢下场62即夺冠；败者组冠军赢场62时，两人进入场63，从0∶0开始抢13。':'胜者 → '+(destination(id,'w')||'结束')+'　｜　负者 → '+(destination(id,'l')||'淘汰');
 $('mError').textContent='';$('submitScore').hidden=!can;$('clearScore').hidden=!authed()||m.status!=='done';if(!$('match').open)$('match').showModal();if(can)$('val0').focus();
}
async function changeScore(rec){
 if(state.rev!==editRev){$('mError').textContent='数据已在其他窗口更新，请关闭后重新选择。';return}
 const next={...state,records:{...state.records}};if(rec)next.records[selected]=rec;else delete next.records[selected];
 const check=evaluate(next.records);const removed=Object.keys(next.records).filter(id=>check[id].status!=='done');
 if(removed.length&&!confirm('此次更改会撤销下游场次 '+removed.map(n=>'#'+pad(n)).join('、')+' 的比分，需要重新录入。继续吗？'))return;
 for(const id of removed)delete next.records[id];if(await commit(next))$('match').close();
}
$('scoreForm').onsubmit=e=>{e.preventDefault();const g=games[selected],m=model[selected],scores=[$('val0').valueAsNumber,$('val1').valueAsNumber];if(!validScore(scores,g.race)){$('mError').textContent='请输入有效终场比分：胜者恰为'+g.race+'局，另一方少于'+g.race+'局。';return}changeScore({ids:m.slots.slice(),score:scores})};
$('clearScore').onclick=()=>{if(confirm('撤销本场比分？'))changeScore(null)};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$('names').onclick=()=>{editRev=state.rev;$('namesInput').value=state.names.join('\n');$('rError').textContent=Object.keys(state.records).length?'已开始录分；仅可按原签位修正姓名。':'';$('shuffle').disabled=!!Object.keys(state.records).length;$('roster').showModal()};
function takeNames(){const a=$('namesInput').value.trim().split(/\r?\n/).map(v=>v.trim());if(a.length!==30||a.some(n=>!n||n.length>28)||new Set(a).size!==30){$('rError').textContent='请填写30个不重复的姓名，每行一人、最多28个字符。同名者请加部门或编号。';return null}return a}
$('shuffle').onclick=()=>{const a=takeNames();if(!a)return;for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}$('namesInput').value=a.join('\n');$('rError').textContent='签序已打乱，点击保存后生效。'};
$('saveNames').onclick=async()=>{const a=takeNames();if(!a)return;if(editRev!==state.rev){$('rError').textContent='其他窗口已更新，请重新打开名单。';return}if(Object.keys(state.records).length&&a.some((v,i)=>state.names.includes(v)&&state.names[i]!==v)){$('rError').textContent='已有比赛结果，不能互换签位。请只修正原签位姓名。';return}if(Object.keys(state.records).length&&!confirm('已有比分。确认这些姓名对应原选手签位吗？'))return;if(await commit({...state,names:a}))$('roster').close()};
let rosterRevision;
function openPlayerEditor(slot=1){
  rosterRevision=state.rev;
  const list=$('playerInputs');
  list.replaceChildren();
  state.names.forEach((value,i)=>{
    const label=node('label'),field=node('input');
    field.value=value;
    field.maxLength=28;
    field.required=true;
    field.autocomplete='off';
    label.append(node('span','',pad(i+1)+'号签'),field);
    list.append(label);
  });
  $('playerError').textContent='';
  $('playerEditor').showModal();
  const target=list.querySelectorAll('input')[slot-1];
  target.focus();
  target.select();
}
$('editPlayers').onclick=()=>openPlayerEditor();
$('playerForm').onsubmit=async e=>{
  e.preventDefault();
  if(state.rev!==rosterRevision){$('playerError').textContent='另一窗口已更新数据，请关闭并重新打开姓名编辑。';return}
  const fields=Array.from($('playerInputs').querySelectorAll('input'));
  const names=fields.map(field=>field.value.trim());
  const invalid=names.findIndex((v,i)=>!v||names.indexOf(v)!==i);
  if(invalid!==-1){$('playerError').textContent='请填写姓名。同名选手请在姓名后加部门或编号。';fields[invalid].focus();return}
  const activeMatch=$('match').open;
  const canContinue=activeMatch && editRev===state.rev;
  if(!await commit({...state,names}))return;
  if(canContinue){
    editRev=state.rev;
    model[selected].slots.forEach((slot,i)=>{
      if(slot>0){const el=$('matchName'+i);el.textContent=pname(slot);el.nextElementSibling.setAttribute('aria-label','修改'+pname(slot)+'的姓名')}
    });
  }
  $('playerEditor').close();
};
function tab(which){for(const b of document.querySelectorAll('[data-tab]')){const on=b.dataset.tab===which;b.classList.toggle('on',on);$(b.dataset.tab).hidden=!on}if(which==='map'&&loaded)drawChart()}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$('round').add(new Option('全部轮次','all'));phases.forEach((p,i)=>$('round').add(new Option(p.title,i)));$('round').value='0';
$('round').onchange=$('status').onchange=renderCards;$('available').onclick=()=>{$('round').value='all';$('status').value='ready';renderCards()};
days.forEach((d,i)=>{const box=node('article','day');box.append(node('b','',d.date),node('span','','　'+d.week),node('h3','',d.name+' · '+d.count),node('p','','场'+d.range+'　'+d.target));const ul=node('ul');phases.filter(p=>p.day===i).forEach(p=>ul.append(node('li','','#'+pad(p.ids[0])+(p.ids.length>1?'–'+pad(p.ids.at(-1)):'')+'　'+p.title+'　抢'+p.race)));box.append(ul);$('days').append(box)});

const CW=3580,CH=2630,BW=342,BH=70;
function layout(){
 const a={};function put(ids,x,start,step){ids.forEach((id,i)=>a[id]={x,y:start+i*step})}
 const seq=(s,n)=>Array.from({length:n},(_,i)=>s+i);
 put(seq(1,16),66,332,76);put(seq(25,8),584,370,152);put(seq(41,4),1102,446,304);put(seq(49,2),1620,598,608);
 put([55],2138,902,0);put([62],2656,902,0);put([63],3140,902,0);
 for(const [start,n,col,y,step] of [[17,8,0,1720,94],[33,8,1,1720,94],[45,4,2,1767,188],[51,4,3,1767,188],[56,2,4,1861,376],[58,2,5,1861,376],[60,1,6,2049,0],[61,1,7,2049,0]])put(seq(start,n),66+col*442,y,step);
 return a;
}
function drawChart(){
 const cv=$('chart');cv.width=CW;cv.height=CH;const c=cv.getContext('2d');const pos=layout();hits=[];
 function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function text(x,y,v,size,color,bold=false,max=9999){c.fillStyle=color;c.font=(bold?'bold ':'')+size+'px "Microsoft YaHei","PingFang SC",sans-serif';c.textBaseline='middle';let s=String(v);if(c.measureText(s).width>max){while(s.length&&c.measureText(s+'…').width>max)s=s.slice(0,-1);s+='…'}c.fillText(s,x,y)}
 function path(arr,color='#99AB9B',width=2){c.beginPath();c.strokeStyle=color;c.lineWidth=width;arr.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}
 rect(0,0,CW,CH,'#F7F5EC');rect(0,0,CW,172,'#103E32');text(64,61,'中式黑八单人挑战赛  /  30人双败对阵图',52,'#F8EACF',true);text(66,130,'独秀 · 同辉　｜　桂林研发中心台球协会 2026 第二届　｜　12月5日—12月12日　·　星盛台球俱乐部',27,'#D8E3D6');
 text(2690,67,'32签位　·　30人　·　2个首轮轮空',37,'#F6D3A9',true);text(2690,125,'场号沿用32签表；实际对赛58或59场',26,'#D8E3D6');
 text(68,216,'首轮与胜者组',34,'#174D38',true);
 const heads=[['首轮 · 14场实赛',66],['胜者组第一轮',584],['胜者组第二轮',1102],['胜者组半决赛',1620],['胜者组决赛',2138],['总决赛',2656],['决胜加赛（如需）',3140]];
 heads.forEach(([t,x])=>text(x,269,t,25,'#354F40',true));
 rect(0,1529,CW,94,'#E1E9DC');text(68,1577,'败者组',34,'#174D38',true);text(285,1578,'每场负者淘汰。带“负”标记的签位来自相应胜者组场次。',26,'#46644E');
 ['第一轮','第二轮','第三轮','第四轮','第五轮','第六轮','半决赛','决赛'].forEach((s,i)=>text(66+i*442,1655,'败者组'+s,25,'#354F40',true));
 for(const g of games.slice(1)){
  const p=pos[g.id];g.src.forEach((s,j)=>{if(!s.w||g.id===63)return;const from=pos[s.w];if((from.y>1530)!==(p.y>1530))return;
  const ax=from.x+BW,ay=from.y,bx=p.x,by=p.y+(j?16:-14),mid=(ax+bx)/2;path([[ax,ay],[mid,ay],[mid,by],[bx,by]])})
 }
 for(const g of games.slice(1)){
  const {x,y}=pos[g.id],m=model[g.id],muted=['off','conditional','bye'].includes(m.status);
  rect(x,y-35,BW,BH,'#B7C6B6');rect(x+1,y-34,BW-2,BH-2,muted?'#EBEEE4':'#FFFDF6');
  rect(x,y-35,68,BH,m.status==='done'?'#97663B':m.status==='ready'?'#27634E':'#52695A');
  text(x+9,y-9,'#'+pad(g.id),23,'#FFF5E3',true);text(x+10,y+16,'抢'+g.race,16,'#EFE7D5');
  path([[x+69,y],[x+BW-1,y]],'#D4DCCD',1);
  m.slots.forEach((slot,j)=>{const yy=y+(j?16:-17);
    const src=g.src[j];const source=sourceText(src);const value=pname(slot,'待定');
    text(x+79,yy,source,16,'#5C7161',false,65);text(x+145,yy,value,22,m.win&&slot===m.win?'#165F42':'#172F26',true,151);
    const marker=m.score?m.score[j]:(m.status==='bye'&&slot?'晋':'');text(x+303,yy,marker,20,'#1B6549',true);
  });hits.push({id:g.id,x,y:y-35,w:BW,h:BH});
 }
 const explain=(x,y,b,s)=>{text(x,y,b,27,'#284E3B',true);text(x,y+48,s,23,'#455C4D')};
 explain(2138,1080,'总决赛衔接','场55胜者对阵场61胜者。');
 explain(2656,1080,'场62结束后','胜者组冠军赢下即夺冠。');
 explain(3110,1080,'场63启动条件','败者组冠军赢场62，加赛抢13。');
 if($('places').textContent)text(1620,1308,$('places').textContent,25,'#76532C',true,1800);
 text(2718,2140,'负者获第四名',23,'#46644E');text(3160,2140,'负者获季军',23,'#46644E');text(3160,2181,'胜者进入场62',23,'#46644E');
 rect(0,2468,CW,162,'#E1E9DC');text(66,2515,'读图　｜　# 为场号，“#25 负”表示场25负者。每张卡片右侧显示已录入的终场比分。',29,'#264636',true);
 text(66,2575,'轮空无比分、无负者。场01、16为首轮轮空，场17、24在上游产生晋级人选后自动通过。',25,'#476454');
 return cv;
}
$('chart').onclick=e=>{const r=$('chart').getBoundingClientRect(),x=(e.clientX-r.left)*CW/r.width,y=(e.clientY-r.top)*CH/r.height;const h=hits.find(h=>x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h);if(h)openMatch(h.id)};
$('zoom').onclick=()=>{const z=$('chart').classList.toggle('zoom');$('zoom').textContent=z?'适合宽度':'放大查看'};
function downloadImage(url){
  const a=node('a');
  a.href=url;
  a.download='独秀同辉-30人单打对阵图-'+new Date().toLocaleDateString('sv-SE')+'.png';
  document.body.append(a);a.click();a.remove();
}
function chartBlob(){
  return new Promise((resolve,reject)=>drawChart().toBlob(blob=>blob?resolve(blob):reject(Error('图片生成失败，请重试。')),'image/png'));
}
let previewURL='',previewRequest=0;
async function openPreview(){
  const request=++previewRequest;
  const dialog=$('previewDialog'),img=$('previewImage');
  img.classList.remove('zoomed');
  $('previewZoom').textContent='放大查看';
  $('previewZoom').disabled=$('savePreview').disabled=true;
  $('previewInfo').textContent='正在生成预览…';
  dialog.showModal();
  try{
    const blob=await chartBlob();
    if(request!==previewRequest||!dialog.open)return;
    previewURL=URL.createObjectURL(blob);
    img.src=previewURL;
    await img.decode();
    if(request!==previewRequest||!dialog.open)return;
    $('previewInfo').textContent='PNG　·　'+CW+' × '+CH;
    $('previewZoom').disabled=$('savePreview').disabled=false;
    $('previewScroll').scrollTo(0,0);
  }catch(err){if(request===previewRequest)$('previewInfo').textContent='无法显示预览，请关闭后重试。'}
}
$('previewDialog').addEventListener('close',()=>{
  previewRequest++;
  $('previewImage').removeAttribute('src');
  if(previewURL)URL.revokeObjectURL(previewURL);
  previewURL='';
});
$('previewZoom').onclick=()=>{$('previewZoom').textContent=$('previewImage').classList.toggle('zoomed')?'适合宽度':'放大查看'};
$('savePreview').onclick=()=>{if(previewURL)downloadImage(previewURL)};
document.querySelectorAll('.previewAction').forEach(btn=>btn.onclick=openPreview);
document.querySelectorAll('.export').forEach(btn=>btn.onclick=async()=>{
  try{const url=URL.createObjectURL(await chartBlob());downloadImage(url);setTimeout(()=>URL.revokeObjectURL(url),30000)}
  catch(err){alert(err.message)}
});
updateRole();
$('round').value='all';
tab('map');
refresh();
setInterval(()=>{if(!document.hidden)refresh()},8000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
window.addEventListener('online',refresh);
