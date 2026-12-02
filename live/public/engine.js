
'use strict';
const phases=[];
const games=[null];
const W=n=>({w:n}), L=n=>({l:n}), P=n=>({p:n});
const winners=(start,count)=>Array.from({length:count},(_,i)=>W(start+i));
const losers=(start,count)=>Array.from({length:count},(_,i)=>L(start+i));
const pairs=items=>Array.from({length:items.length/2},(_,i)=>items.slice(i*2,i*2+2));
const zip=(a,b)=>a.map((s,i)=>[s,b[i]]);
function phase(title,kind,day,race,sources){
  const group={title,kind,day,race,ids:[]}; phases.push(group);
  for(const src of sources){const id=games.length;games.push({id,src,group,race});group.ids.push(id)}
}
const opening=[P(1),P(0),...Array.from({length:28},(_,i)=>P(i+2)),P(0),P(30)];
phase('首轮','首轮',0,5,pairs(opening));
phase('败者组第一轮','败者组',0,5,pairs(losers(1,16)));
phase('胜者组第一轮','胜者组',0,5,pairs(winners(1,16)));
phase('败者组第二轮','败者组',1,5,zip(winners(17,8),losers(25,8).reverse()));
phase('胜者组第二轮','胜者组',1,7,pairs(winners(25,8)));
phase('败者组第三轮','败者组',1,7,pairs(winners(33,8)));
phase('胜者组半决赛','胜者组',1,9,pairs(winners(41,4)));
phase('败者组第四轮','败者组',1,7,zip(winners(45,4),[42,41,44,43].map(L)));
phase('胜者组决赛','胜者组',1,9,[[W(49),W(50)]]);
phase('败者组第五轮','败者组',1,7,pairs(winners(51,4)));
phase('败者组第六轮','败者组',2,7,zip(winners(56,2),[50,49].map(L)));
phase('败者组半决赛','败者组',2,9,[[W(58),W(59)]]);
phase('败者组决赛','败者组',2,9,[[W(60),L(55)]]);
phase('总决赛','决赛',2,13,[[W(55),W(61)]]);
phase('决胜加赛','决赛',2,13,[[W(55),W(61)]]);
const pad=n=>String(n).padStart(2,'0');
function sourceText(src){if('p' in src)return src.p?pad(src.p)+'号签':'轮空';return '#'+pad(src.w||src.l)+(src.w?' 胜':' 负')}
function validScore(v,race){return Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=race)&&Math.max(...v)===race&&v[0]!==v[1]}
function evaluate(records){
  const out=[null];
  for(const g of games.slice(1)){
    const slots=g.src.map(s=>'p' in s?s.p:s.w?out[s.w].win:out[s.l].lose);
    const m={slots,status:'wait',win:null,lose:null,score:null};
    if(g.id===63 && (out[62].status!=='done'||out[62].win!==out[61].win))m.status=out[62].status==='done'?'off':'conditional';
    else if(slots.every(x=>x!==null)){
      if(slots.includes(0)){m.status='bye';m.win=slots[0]||slots[1];m.lose=0}
      else{
        m.status='ready';
        const rec=records[g.id];
        if(rec&&rec.ids[0]===slots[0]&&rec.ids[1]===slots[1]&&validScore(rec.score,g.race)){
          m.status='done';m.score=rec.score;
          const a=rec.score[0]>rec.score[1]?0:1;m.win=slots[a];m.lose=slots[1-a];
        }
      }
    }
    out.push(m);
  }
  return out;
}
const days=[
 {date:'12.05',week:'周六',name:'开赛日',range:'01–32',target:'完成首轮、败者组第一轮和胜者组第一轮。',count:'28场'},
 {date:'12.06',week:'周日',name:'晋级日',range:'33–57',target:'推进胜败两组，产生胜者组冠军和败者组第六轮对阵。',count:'25场'},
 {date:'12.12',week:'周六',name:'决赛日',range:'58–63',target:'决出前四名、季军和冠亚军，预留一场决胜加赛。',count:'5或6场'}
];

const fresh=()=>({version:1,rev:0,names:Array.from({length:30},(_,i)=>'选手'+pad(i+1)),records:{}});

export {fresh, games, phases, days, pad, sourceText, evaluate, validScore};
