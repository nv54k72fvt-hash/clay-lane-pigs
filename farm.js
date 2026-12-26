(function(modules){'use strict';const cache=Object.create(null);function require(id){if(!cache[id]){const m=cache[id]={exports:{}};modules[id](m,m.exports,require)}return cache[id].exports}require('web-src/main');})({
"Day":function(module,exports,require){
'use strict';

// Every date is a Clay Lane calendar label. Avoid converting it to the
// device's time zone when presenting a rota or applying an exception.
const {React,h,Stack,Row,Card,Title,Heading,Label,Txt,Hint,Button,Field,Chip,Check,Icon,colors,uid}=require("web-src/ui");
const {Alert,Pressable,View,Text}=require("web-src/ui");
const {getVisit,faultsFor,addDay,week,planWeek}=require("core/data");
const {isAvailable}=require("core/rota");
const {useState}=React;
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
const faultLabels=['','Water supply flagged','Missing pig reported','Fence problem reported'];
const dateText=d=>weekdays[(new Date(d.slice(0,10)+'T12:00:00Z').getUTCDay()+6)%7]+' '+Number(d.slice(8,10))+' '+months[Number(d.slice(5,7))-1].slice(0,3);
const longDate=d=>dateText(d)+' '+d.slice(0,4);
const clock=t=>new Date(t).toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false});
const pigCount=n=>n===1?'1 pig':n+' pigs';
const duty=day=>day+'/am';
const who=(db,id)=>db.members.find(m=>m.id===id)?.name||(id?'Former member':'Unassigned');
const fmtRange=(a,b)=>a===b?longDate(a):dateText(a)+' – '+longDate(b);
const confirmAction=(title,body,label,yes)=>Alert.alert(title,body,[{text:'Cancel',style:'cancel'},{text:label,onPress:yes}]);
const dark={color:colors.green,fontWeight:'700'};
const alertText={color:colors.red,fontWeight:'700'};
const split={flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10};
const smallButton=(label,onPress,extra={})=>h(Button,{label,tone:'secondary',onPress,...extra});
const jump=(label,icon,go,screen,params)=>smallButton(label,()=>go(screen,params),{icon});
const labels=v=>['Pigs fed','Water flowing',v.plan.count===1?'Pig seen':'All '+v.plan.count+' pigs seen','Fence working'];
const attendance=(db,v)=>v.coverAt?'Cover by '+who(db,v.member)+'  ·  Rota '+who(db,v.scheduled):who(db,v.member);
const withExtras=plan=>plan.feeds?.some(line=>line.items?.length);
// This is an ordinary message to the lead. A confirmed handover remains a
// separate live operation, so a request never locks the visit or reassigns it.
function CoverRequest({db,day,me,online,send,go,session}){
 const [busy,wait]=useState(false);
 const text='I cannot feed on '+longDate(day)+'. Please arrange cover.';
 const existing=db.issues.find(i=>!i.resolved&&i.by===me.id&&i.kind==='Feed'&&i.text===text);
 if(existing){
   const queued=session?.queue?.some(i=>i.action==='report'&&i.payload.id===existing.id);
   return h(Stack,{gap:6},
     h(Label,null,queued?'Cover request waiting to send':existing.ack?'An admin has seen your request':'Cover requested'),
     h(Hint,null,'You are still on the rota. Confirm the handover with an admin.'),
     smallButton('View my reports',()=>go('Inbox')));
 }
 function ask(){
   confirmAction('Request cover for '+dateText(day)+'?',
    'The duty lead will receive your request'+(online?'':' when you reconnect')+'. You stay on the rota until a handover is agreed. Call an admin if it is urgent.',
    'Request cover',async()=>{
      wait(true);
      try{await send('report',{id:uid('p'),kind:'Feed',urgent:false,text});}
      finally{wait(false)}
    });
 }
 return smallButton('Request cover · '+dateText(day),ask,{disabled:busy,icon:'people-outline'});
}
function Plan({plan}){
 if(!plan.feeds?.length)return null;
 return h(Stack,{gap:10},
   withExtras(plan)?h(Hint,null,'The total includes supplements. Use the amounts below for each whole group.'):null,
   plan.feeds.map(line=>h(Stack,{key:line.id,gap:5,style:{borderTopWidth:1,borderTopColor:colors.line,paddingTop:10}},
   h(Label,null,line.name+'  ·  '+pigCount(line.count)),
   h(Txt,{style:dark},(line.mainKg??line.kg)+' kg '+line.product),
   (line.items||[]).map(item=>h(Txt,{key:item.name},'+ '+item.grams+' g '+item.name)),
   line.items?.length?h(Label,null,'Group total · '+line.kg+' kg'):null,
   line.instructions?h(Txt,null,line.instructions):null
 )));
}
function Status({v,faults}){
 const done=v.ticks.filter(Boolean).length,alerts=Object.keys(faults).length;
 return h(Stack,{gap:6},
   h(View,{style:{flexDirection:'row',gap:5},accessible:false},v.ticks.map((ok,i)=>h(View,{key:i,style:{flex:1,height:6,borderRadius:4,backgroundColor:faults[i]?colors.red:ok?colors.green:colors.line}}))),
   h(Hint,null,done+' of 4 checks complete'+(alerts?'  ·  '+alerts+' flagged':''))
 );
}
function VisitForm({v,record,db,send}){
 const [actual,setActual]=useState(String(v.plan.kg));
 const [note,setNote]=useState(v.note);
 const faults=faultsFor(db,record.key);
 const complete=v.ticks.every((ok,i)=>ok||faults[i]);
 const flagged=Object.keys(faults).map(i=>faultLabels[i]);
 const kg=Number(actual.trim().replace(',','.'));
 const valid=/^\d*(?:[.,]\d{1,3})?$/.test(actual.trim())&&kg>=0.01&&kg<=9999;
 function finish(){
   const text=['Confirm '+kg+' kg actually fed. This closes the visit.'];
   if(kg!==v.plan.kg)text.push('The approved plan was '+v.plan.kg+' kg.');
   if(flagged.length)text.push(flagged.join('\n')+'\nThese checks will stay flagged in the logbook.');
   confirmAction('Finish today’s feed?',text.join('\n\n'),'Finish feed',()=>send('finish',{...record,actual:kg,note,accept:flagged.length>0}));
 }
 return h(Stack,null,
   h(Card,null,
     h(Heading,null,'Checklist'),
     h(Status,{v,faults}),
     v.ticks.map((checked,index)=>{
       if(faults[index])return h(Txt,{key:index,style:alertText},faultLabels[index]);
       const toggle=()=>send('tick',{...record,index,value:!checked});
       return h(Check,{key:index,checked,label:labels(v)[index],onPress:()=>{
         if(!index&&checked)confirmAction('Undo feeding check?','Only undo this if the box was ticked by mistake.','Undo check',toggle);
         else toggle();
       }});
     })
   ),
   h(Card,null,
     h(Heading,null,'Finish visit'),
     h(Field,{label:'Actual total fed (kg)',hint:withExtras(v.plan)?'Include main feed and supplements together.':undefined,value:actual,onChangeText:setActual,keyboardType:'decimal-pad',maxLength:8}),
     !valid?h(Txt,{style:alertText},'Enter 0.01 to 9,999 kg, to the nearest gram.'):null,
     h(Field,{label:'Note for the next feeder',value:note,onChangeText:setNote,multiline:true,maxLength:500,placeholder:'Optional handover'}),
     note.trim()!==v.note?smallButton('Save note for later',()=>send('note',{...record,note})):null,
     !complete?h(Hint,null,'Finish the remaining checks or report a problem.'):null,
     h(Button,{label:flagged.length?'Finish with flagged checks':'Finish feed',icon:'checkmark-circle-outline',disabled:!complete||!valid,onPress:finish})
   )
 );
}
function Today({db,me,today,go,online,send,lead,solo,session}){
 const key=duty(today), v=getVisit(db,key), plan=v.plan;
 const own=v.member===me.id;
 const record={key,member:me.id,kg:plan.kg,type:plan.type,count:plan.count,feeds:plan.feeds||[]};
 const previous=Object.keys(db.visits).filter(k=>k<today&&db.visits[k].done).sort().pop();
 const last=previous&&db.visits[previous];
 const another=!!db.visits[today+'/pm'];
 const covered=v.coverAt?attendance(db,v):v.member?'On duty  ·  '+who(db,v.member):'No feeder assigned';
 const report=jump('Report an issue','alert-circle-outline',go,'Report');
 const contact=jump('Contact an admin','call-outline',go,'Contacts');
 const disputed=session?.review?.some(({action,payload})=>payload.key===key&&
   (action==='finish'||action==='tick'&&payload.index===0&&payload.value===true));
 if(disputed&&!v.done&&!v.ticks[0])return h(Stack,null,
   h(Label,null,longDate(today)),h(Title,null,'Check before feeding'),
   h(Card,{tone:'warn'},h(Heading,null,'The pigs may already have been fed'),
     h(Txt,null,'This phone recorded a feed that did not reach the shared log. Do not feed again. Check with an admin and review the saved entry.'),
     contact,jump('Review saved entries','clipboard-outline',go,'Review')),
   report,jump('Feed history','time-outline',go,'History'));
 if(!db.settings.ready)return h(Stack,null,
   h(Title,null,'Daily feed'),
   h(Card,{tone:'warn'},h(Heading,null,'Waiting for a feed plan'),h(Txt,null,'Check with the lead before feeding.'),
     lead?jump(db.settings.planning?'Set feed plan':'Set up the herd','leaf-outline',go,db.settings.planning?'Rations':'Start'):null),
   contact,report);
 function takeOver(){
   confirmAction('Cover today’s feed?',(v.member?'Agree the handover with '+who(db,v.member)+' or the lead.':'Agree the handover with the lead.')+
     ' Confirm no one has fed the pigs. The rota will stay as it is.','Confirm handover',()=>send('cover',{...record,scheduled:v.member,confirmed:true}));
 }
 return h(Stack,null,
   h(Label,null,longDate(today)),
   h(Title,null,v.done?'Feed logged':v.ticks[0]?'Pigs fed':'Daily feed'),
   !online&&!v.done?h(Card,{tone:'warn'},h(Heading,null,'Offline'),h(Txt,null,'Confirm today’s ration and who has fed with an admin before giving any feed.')):null,
   another?h(Card,{tone:'warn'},h(Txt,{style:alertText},'There is another entry today. Check with an admin before feeding.')):null,
   h(Card,{tone:'green'},
     h(Label,null,v.done?'Logged at '+clock(v.done):plan.once?'Today’s plan only':'Once daily  ·  '+pigCount(plan.count)),
     h(Title,null,(v.done?v.actual:plan.kg)+' kg '+(v.done?'fed':'total')),
     h(Txt,{style:dark},plan.type+(v.done||plan.once?'  ·  '+pigCount(plan.count):'')),
     h(Txt,null,covered),
     v.ticks[0]||v.done?h(Txt,{style:alertText},'Do not feed again today.'):null,
     !v.done?h(Plan,{plan}):null),
   own&&!lead&&!solo&&!db.visits[key]&&!another?h(CoverRequest,{db,day:today,me,online,send,go,session}):null,
   v.done?h(Card,null,h(Status,{v,faults:faultsFor(db,key)}),v.note?h(Txt,null,v.note):null):null,
   !v.done&&!own&&!another?h(Card,{tone:db.visits[key]?'warn':undefined},
     db.visits[key]?h(Txt,null,'The visit has started. Check with an admin before doing anything else.'):
       h(Stack,null,h(Txt,null,online?'Helping out? You can record the visit without changing the rota.':'Reconnect to confirm a handover.'),
         h(Button,{label:'I’m covering today',icon:'people-outline',disabled:!online,onPress:takeOver}))
   ):null,
   !v.done&&(db.settings.note||last?.note)?h(Card,null,
     db.settings.note?h(Stack,{gap:4},h(Label,null,'Feeding instructions'),h(Txt,null,db.settings.note)):null,
     last?.note?h(Stack,{gap:4},h(Label,null,'From '+who(db,last.member)+'  ·  '+dateText(previous)),h(Txt,null,last.note)):null):null,
   !v.done&&own&&!another?h(VisitForm,{key:key+JSON.stringify(plan)+me.id,v,record,db,send}):null,
   report,contact,jump('Feed history','time-outline',go,'History')
 );
}

function History({db,me,go,today}){
 const [mine,setMine]=useState(false), [limit,setLimit]=useState(12);
 const keys=Object.keys(db.visits).filter(k=>!mine||db.visits[k].member===me.id).sort().reverse();
 return h(Stack,null,h(Title,null,'Feed history'),
   h(Row,null,h(Chip,{label:'Everyone',selected:!mine,onPress:()=>setMine(false)}),h(Chip,{label:'My visits',selected:mine,onPress:()=>setMine(true)})),
   !keys.length?h(Card,null,h(Txt,null,'Recorded visits will appear here.')):null,
   keys.slice(0,limit).map(k=>{
     const v=db.visits[k], faults=faultsFor(db,k);
     const outstanding=labels(v).filter((_,i)=>!v.ticks[i]&&!faults[i]);
     return h(Card,{key:k},
       h(Label,null,longDate(k)+(v.done?'  ·  '+clock(v.done):'  ·  Incomplete')),
       h(Heading,null,v.done?v.actual+' kg fed':'Plan of '+v.plan.kg+' kg'),
       h(Txt,null,attendance(db,v)),
       h(Hint,null,v.plan.type+'  ·  '+pigCount(v.plan.count)+(v.done&&v.actual!==v.plan.kg?'  ·  Planned '+v.plan.kg+' kg':'')),
       h(Plan,{plan:v.plan}),
       h(Status,{v,faults}),
       Object.keys(faults).map(i=>h(Txt,{key:i,style:alertText},faultLabels[i])),
       outstanding.length?h(Hint,null,'Outstanding checks — '+outstanding.join(', ')):null,
       v.note?h(Txt,null,v.note):null,
       !v.done&&k===duty(today)?jump('Open today’s visit','arrow-forward-outline',go,'Today'):null);
   }),
   keys.length>limit?smallButton('Show earlier visits',()=>setLimit(limit+12)):null
 );
}

const isConflict=(db,key,id)=>!!id&&!db.visits[key]&&!isAvailable(db.members.find(m=>m.id===id),key);
const changeMonth=(first,n)=>{
 const d=new Date(first+'T12:00:00Z');
 d.setUTCMonth(d.getUTCMonth()+n);
 return d.toISOString().slice(0,10);
};
function Pager({previous,next,back,forward,caption}){
 const arrow=(dir,action,name)=>h(Pressable,{
   hitSlop:2,accessibilityLabel:name,accessibilityRole:'button',disabled:!action,
   accessibilityState:{disabled:!action},onPress:action,style:({pressed})=>({
     height:44,width:44,borderRadius:22,backgroundColor:colors.cream,alignItems:'center',justifyContent:'center',opacity:action?(pressed ? .6:1):.35
   })},h(Icon,{name:'chevron-'+dir,size:20,color:colors.green}));
 return h(View,{style:split},
   arrow('back',previous,back),h(Txt,{style:{...dark,flex:1,textAlign:'center'}},caption),arrow('forward',next,forward));
}
function CalendarGrid({member,month,today,maxDay,from,end,pick}){
 const blanks=(new Date(month+'T12:00:00Z').getUTCDay()+6)%7;
 const last=changeMonth(month,1);
 const rows=[];
 for(let offset=-blanks;addDay(month,offset)<last;offset+=7){
   rows.push(h(View,{key:offset,style:{flexDirection:'row',gap:2}},week(addDay(month,offset)).map(day=>{
     if(day<month||day>=last)return h(View,{key:day,style:{flex:1}});
     const active=day>=today&&day<=maxDay;
     const selected=active&&day>=from&&day<=end;
     const yes=isAvailable(member,duty(day)),override=!!member.dateAvailability?.[day];
     const fill=selected?colors.green:!active?colors.cream:yes?colors.sage:colors.paper;
     const ink=selected?colors.white:active?colors.ink:colors.muted;
     const desc=longDate(day)+(active?(yes?', available':', unavailable')+(override?', set individually':''):'');
     return h(Pressable,{key:day,onPress:()=>pick(day),disabled:!active,accessibilityRole:'button',
       accessibilityLabel:desc,accessibilityState:{selected,disabled:!active},
       style:({pressed})=>({backgroundColor:fill,borderRadius:9,minHeight:50,flex:1,justifyContent:'center',alignItems:'center',
         borderWidth:day===today?2:1,borderColor:day===today?colors.gold:colors.line,opacity:pressed ? .65:active?1:.5})},
       h(Text,{style:{color:ink,fontSize:15,fontWeight:'700'},maxFontSizeMultiplier:1.25},Number(day.slice(-2))),
       active?h(Text,{style:{color:ink,fontSize:11},maxFontSizeMultiplier:1.2},(yes?'Yes':'No')+(override?'•':'')):null);
   })));
 }
 return h(Stack,{gap:3,style:{marginHorizontal:-8}},h(View,{style:{flexDirection:'row',gap:2}},
   weekdays.map(day=>h(Text,{key:day,maxFontSizeMultiplier:1.2,style:{color:colors.muted,fontWeight:'600',fontSize:12,textAlign:'center',flex:1}},day))),rows);
}
function Pattern({member,send}){
 const [days,setDays]=useState(member.availability);
 const changed=days.length!==member.availability.length||days.some(d=>!member.availability.includes(d));
 return h(Card,null,
   h(Heading,null,'Usual days'),
   h(Hint,null,'Choose all the days you can normally feed. Individual dates take priority.'),
   h(Row,null,weekdays.map((name,i)=>{
     const day=(i+1)+'/am', available=days.includes(day);
     return h(Chip,{key:name,label:name,selected:available,onPress:()=>setDays(available?days.filter(d=>d!==day):[...days,day])});
   })),
   changed?h(Button,{label:'Save weekly pattern',onPress:()=>send('member',{id:member.id,name:member.name,days})}):null);
}
function PickDates({db,today,member,send,review,start}){
 const initial=start.slice(0,7)+'-01';
 const [month,setMonth]=useState(initial);
 const [selection,setSelection]=useState(null);
 const maxDay=addDay(today,730);
 const from=selection?.from,end=selection?.end;
 const clashes=Object.keys(db.rota).filter(k=>k>=today&&k.endsWith('/am')&&db.rota[k]===member.id&&isConflict(db,k,member.id)).sort();
 function pick(day){
   if(!selection||day<from||from!==end)setSelection({from:day,end:day});
   else if(day===from)setSelection(null);
   else if(day<=addDay(from,365))setSelection({from,end:day});
   else Alert.alert('Choose a shorter range','Select up to one year at a time.');
 }
 async function save(choice){
   if(await send('availabilityDate',{id:member.id,from,end,choice}))setSelection(null);
 }
 return h(Stack,null,
   clashes.length?h(Card,{tone:'warn'},h(Heading,null,'Cover needed'),
     h(Txt,null,member.name+' is still on the rota for '+clashes.length+' unavailable '+(clashes.length===1?'day.':'days.')+' Agree cover with an admin.'),
     h(Row,null,clashes.slice(0,7).map(k=>h(Chip,{key:k,label:dateText(k),onPress:()=>review(k.slice(0,10))})))):null,
   h(Card,null,
     h(Pager,{back:'Previous month',forward:'Next month',
       caption:months[Number(month.slice(5,7))-1]+' '+month.slice(0,4),
       previous:month.slice(0,7)>today.slice(0,7)?()=>setMonth(changeMonth(month,-1)):null,
       next:changeMonth(month,1)<=maxDay?()=>setMonth(changeMonth(month,1)):null}),
     h(CalendarGrid,{member,month,today,maxDay,from,end,pick}),
     h(Hint,null,'Yes means available. A dot marks a date set individually. Select one day, then tap a later date for a range.'),
     selection?h(Stack,null,
       h(Heading,null,fmtRange(from,end)),
       h(Button,{label:'Available',onPress:()=>save('yes')}),
       smallButton('Unavailable',()=>save('off')),
       smallButton('Use weekly pattern',()=>save('usual')),
       smallButton('Clear selection',()=>setSelection(null),{tone:'ghost'})):null,
     h(Hint,null,'Existing duties stay in place when availability changes.')),
   h(Pattern,{key:member.id+JSON.stringify(member.availability),member,send}));
}

function Assign({db,day,send,close}){
 const key=duty(day);
 const options=db.members.filter(m=>isAvailable(m,key));
 const [id,setId]=useState(db.rota[key]||'');
 const valid=!id||options.some(m=>m.id===id);
 return h(Stack,{style:{paddingBottom:8}},
   h(Label,null,'Available feeders'),
   !options.length?h(Hint,null,'No one has marked this day as available.'):null,
   h(Row,null,[...options,{id:'',name:'Unassigned'}].map(m=>h(Chip,{key:m.id||'none',label:m.name,selected:id===m.id,onPress:()=>setId(m.id)}))),
   !valid?h(Txt,{style:alertText},'The current feeder is unavailable.'):null,
   h(Hint,null,'A manual assignment stays fixed until you change or clear it.'),
   h(Button,{label:id?'Assign '+who(db,id):'Clear assignment',disabled:!valid,onPress:async()=>{
     if(await send('assign',{key,member:id}))close();
   }}),
   smallButton('Cancel',close,{tone:'ghost'}));
}

function WeekList({db,lead,today,start,setStart,me,send,go,online,solo,session}){
 const [edit,setEdit]=useState('');
 const [proposal,setProposal]=useState(null);
 const days=week(start), first=days[0],last=days[6];
 const schedule=proposal||db.rota;
 const max=addDay(today,730);
 const changeStart=d=>{setStart(d<today?today:d);setEdit('');};
 return h(Stack,null,
   h(Card,null,
     proposal?h(Heading,null,'Suggested rota'):null,
     h(Pager,{back:'Previous week',forward:'Next week',caption:fmtRange(first,last),
       previous:!proposal&&first>today?()=>changeStart(addDay(first,-7)):null,
       next:!proposal&&addDay(last,7)<=max?()=>changeStart(addDay(first,7)):null}),
     days.map(day=>{
       const key=duty(day),v=db.visits[key];
       const id=schedule[key]||'', mine=me.id===id, fixed=!!db.pins[key];
       const clash=(lead||mine)&&isConflict(db,key,id), change=proposal&&id!==(db.rota[key]||'');
       const editable=lead&&!v&&!proposal;
       const caption=v?.done?'Logged':v?'Started':clash?'Cover needed':!id?'Open':fixed?'Fixed':change?'Proposed':'';
       const name=v?.coverAt?attendance(db,v):who(db,id)+(mine?' (you)':'');
       const onPress=editable?()=>setEdit(edit===day?'':day):!proposal&&day===today?()=>go('Today'):null;
       const body=h(View,{style:{...split,paddingVertical:9,minHeight:52}},
         h(Stack,{gap:4,style:{flex:1}},h(Label,null,dateText(day)+(day===today?'  ·  Today':'')),h(Txt,{style:mine?dark:undefined},name)),
         caption?h(Hint,{style:{...(clash||!id&&!v?alertText:dark),maxWidth:'35%'}},caption):null,
         onPress?h(Icon,{name:editable&&edit===day?'chevron-up':'chevron-forward',size:16,color:colors.muted}):null);
       return h(Stack,{key:key,style:{borderTopWidth:1,borderTopColor:colors.line}},
         onPress?h(Pressable,{accessibilityRole:'button',onPress},body):body,
         mine&&!lead&&!solo&&!v&&!db.visits[day+'/pm']?h(CoverRequest,{db,day,me,online,send,go,session}):null,
         editable&&edit===day?h(Assign,{db,day,send,close:()=>setEdit('')}):null);
     }),
     !proposal&&first!==today?smallButton('Back to today',()=>changeStart(today),{tone:'ghost'}):null,
     h(Hint,null,lead?'Fixed duties and started visits stay in place. Open days still need cover.':'Contact an admin if you cannot feed. The rota stays in place when someone covers.')),
   !lead?jump('Contact an admin','call-outline',go,'Contacts'):proposal?
     h(Stack,null,
       h(Button,{label:'Use this rota',onPress:async()=>{if(await send('apply',{start,rota:proposal}))setProposal(null);}}),
       smallButton('Keep existing rota',()=>setProposal(null))):
     h(Stack,null,h(Button,{label:'Suggest a rota',icon:'calendar-outline',onPress:()=>{setEdit('');setProposal(planWeek(db,start,true));}}),
       h(Hint,null,'Suggestions consider availability and the past 28 days of duties. Tap any unstarted day to assign it manually.'),
       jump('Manage feeders','people-outline',go,'Team')));
}

function Rota(props){
 const {db,today,lead,me,params={},go}=props;
 const [mode,setMode]=useState(params.memberId||params.availability?'calendar':'week');
 const [id,setId]=useState(lead&&params.memberId||me.id);
 const [first,setFirst]=useState(today);
 const selected=lead&&db.members.find(m=>m.id===id)||db.members.find(m=>m.id===me.id);
 const start=first<today?today:first;
 function review(day){
   const lastStart=addDay(today,724);
   setFirst(day>lastStart?lastStart:day);setMode('week');
 }
 return h(Stack,null,
   h(Title,null,mode==='calendar'?'Availability':'Feeding rota'),
   h(Row,null,h(Chip,{label:'Duties',selected:mode==='week',onPress:()=>setMode('week')}),
     h(Chip,{label:'Availability',selected:mode==='calendar',onPress:()=>setMode('calendar')})),
   mode==='week'?h(WeekList,{...props,start,setStart:setFirst,key:today}):h(Stack,null,
     lead?h(Stack,null,h(Label,null,'Feeder'),h(Row,null,db.members.map(m=>h(Chip,{key:m.id,label:m.name,selected:m.id===selected.id,onPress:()=>setId(m.id)})))):null,
     h(PickDates,{...props,member:selected,start,review,key:selected.id+today}),
     jump('Contact an admin','call-outline',go,'Contacts')));
}
module.exports={Today,Rota,History};


},
"Growth":function(module,exports,require){
'use strict';

// All calculations and edits use the same pure modules as the group service.
const {React,h,Stack,Row,Card,Title,Heading,Label,Txt,Hint,Button,Field,Chip,Check,colors,uid}=require("web-src/ui");
const {View,Pressable,Image,Alert,Linking}=require("web-src/ui");
const herd=require("core/herd");
const tape=require("core/tape");
const {maxItems}=require("core/rations");
const {useState,useRef}=React;

const str=v=>v==null?'':String(v);
const number=v=>{
  const raw=str(v).trim().replace(',','.');
  return !raw?0:/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)?Number(raw):NaN;
};
const fmt=(d,year=true)=>d?new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',
  {day:'numeric',month:'short',...(year?{year:'numeric'}:{}),timeZone:'UTC'}):'';
const dateDigits=d=>d?d.slice(8)+d.slice(5,7)+d.slice(0,4):'';
function readDate(raw){
  if(!raw)return '';
  const d=raw.slice(4)+'-'+raw.slice(2,4)+'-'+raw.slice(0,2);
  return /^\d{8}$/.test(raw)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d?d:null;
}
const pigs=n=>n+(n===1?' pig':' pigs');
const kg=n=>n==null?'—':n+' kg';
const active=db=>(db.groups||[]).filter(g=>!g.archived);
const act=(label,onPress,tone='primary',props={})=>h(Button,{label,onPress,tone,...props});
const hint=s=>h(Hint,null,s),txt=s=>h(Txt,null,s),label=s=>h(Label,null,s),head=s=>h(Heading,null,s);
const metric=s=>h(Heading,{style:{fontSize:27,lineHeight:34,color:colors.green,fontVariant:['tabular-nums']}},s);
const warning=s=>h(Card,{tone:'warn'},txt(s));
const chip=(title,selected,press,key=title)=>h(Chip,{label:title,selected,onPress:press,key});
const toggle=(title,checked,onPress,detail)=>h(Check,{label:title,checked:!!checked,onPress,hint:detail});
const field=(title,value,onChangeText,props={})=>h(Field,{label:title,value:str(value),onChangeText,...props});
const numeric=(title,v,change,whole=false)=>field(title,v,change,{keyboardType:whole?'number-pad':'decimal-pad',maxLength:10});
const dateField=(title,v,change)=>h(Stack,{gap:5},
  field(title+' (DDMMYYYY)',v,x=>change(x.replace(/\D/g,'').slice(0,8)),{keyboardType:'number-pad',maxLength:8,placeholder:'DDMMYYYY'}),
  v?hint(readDate(v)?fmt(readDate(v)):'Enter eight digits, including the year.'):null);
function choose(items,value,change){
  return h(Row,{gap:7},...items.map(x=>{
    const [id,title]=Array.isArray(x)?x:[x,x];
    return chip(title,id===value,()=>change(id),id);
  }));
}
const link=(title,url)=>act(title,()=>Linking.openURL(url).catch(()=>Alert.alert('Guide unavailable','Try again when you are online.')),'ghost');
function attempt(fn){
  try{return {value:fn()};}catch(error){return {error:error.message};}
}
// Keep a double tap from submitting the current pig twice or advancing past one.
function useSave(send){
  const saving=useRef(false);
  return async (action,payload,done)=>{
    if(saving.current)return;
    saving.current=true;
    try {if(await send(action,payload))done();}
    finally {saving.current=false;}
  };
}
function confirm(title,message,verb,submit){
  Alert.alert(title,message,[{text:'Cancel',style:'cancel'},{text:verb,onPress:submit,style:'destructive'}]);
}
function missing(go){
  return h(Card,null,head('Open the herd again'),hint('This selection has changed.'),act('Back to herd',()=>go('Growth')));
}
const context=(g,today)=>{
  const {age,now}=herd.stats(g,today);
  return h(Stack,{gap:4},head(g.name),hint([pigs(g.count),g.breed,g.stage,age==null?'':age+' weeks'].filter(Boolean).join(' · ')),
    now?hint('Average '+kg(now.kg)+' on '+fmt(now.day)+' · '+pigs(now.sample)+' measured'):hint('No measurements yet'));
};
function access(p){
  return p.lead&&p.me?.id==='m0'&&p.me.role==='lead';
}
function Growth(p){
  if(!access(p))return warning('Only leads can view growth records.');
  const {db,params={},go}=p;
  const {mode,id,pig,day}=params;
  const group=active(db).find(g=>g.id===id);
  if(mode==='choose')return h(Stack,null,h(Title,null,'Weigh pigs'),txt('Which group are you measuring?'),
    ...active(db).map(g=>act(g.name+' · '+pigs(g.count),()=>start(go,g,p.today),'secondary',{key:g.id})),
    act('Back to herd',()=>go('Growth'),'ghost'));
  if(id&&!group)return missing(go);
  const animal=group&&tape.list(group).find(a=>a.id===pig);
  if(pig&&!animal)return missing(go);
  const props={...p,params,g:group,animal,key:[mode,id,pig,day].join('/')};
  if(mode==='edit')return h(GroupEditor,props);
  if(group&&mode==='measure'&&animal&&!animal.left)return h(Weigh,props);
  if(group&&mode==='round')return h(Round,props);
  if(group&&mode==='pig'&&animal)return h(Profile,props);
  if(group)return h(Group,props);
  return h(Overview,props);
}
function Overview({db,go,send,today}){
  const groups=active(db),archived=(db.groups||[]).filter(g=>g.archived),all=tape.whole(groups);
  const save=useSave(send);
  const first=all.dates[0],last=all.dates.at(-1);
  return h(Stack,null,h(Title,null,'Growth & feed'),
    groups.length?h(Card,{tone:'green'},label('Herd average'),metric(kg(all.estimate)),
      txt(pigs(all.count)+' · '+groups.length+(groups.length===1?' group':' groups')),
      all.estimate!=null?hint(pigs(all.sampled)+' measured · '+fmt(first)+(first!==last?' to '+fmt(last):'')+
        '. Each group’s latest average is weighted by its current size. '+all.represented+' of '+all.count+' pigs represented.'):hint('Measure your first pig to see an estimate.'),
      act('Weigh pigs',()=>groups.length===1?start(go,groups[0],today):go('Growth',{mode:'choose'})),
      act('Plan daily feed',()=>go('Rations'),'secondary')):
      h(Card,{tone:'green'},head('Start with one group'),txt('Group pigs of a similar age and size that eat the same ration. Each pig gets a separate growth record.')),
    ...groups.map(g=>h(Card,{key:g.id},context(g,today),act('View pigs & growth',()=>go('Growth',{id:g.id}),'secondary'),
      act('Weigh '+g.name,()=>start(go,g,today),'ghost'))),
    act('Add a group',()=>go('Growth',{mode:'edit'}),groups.length?'secondary':'primary'),
    all.measurements.length?h(Card,null,head('Herd history'),hint('Each point averages the pigs measured on that date. The sample may differ between dates.'),h(Trend,{model:all})):null,
    archived.length?h(Card,null,head('Archived groups'),...archived.map(g=>act('Restore '+g.name,
      ()=>save('growRestore',{id:g.id},()=>go('Growth',{id:g.id})),'secondary',{key:g.id}))):null);
}
function GroupEditor({db,g,go,send,today}){
  const [draft,set]=useState(()=>({id:g?.id||uid('g'),name:g?.name||'',breed:g?.breed||'',stage:g?.stage||'',
    count:str(g?.count||1),target:str(g?.target||''),date:dateDigits(g?.born),leaving:[]}));
  const edit=k=>v=>set(d=>({...d,[k]:v}));
  const desired=number(draft.count),leaving=g?g.count-desired:0,born=readDate(draft.date);
  const save=useSave(send),back=()=>go('Growth',g?{id:g.id}:{});
  const snapshot=JSON.stringify([g?.name,g?.count,g?.breed,g?.stage,g?.born,g?.target,g?.pigs]);
  const [original]=useState(snapshot);
  if(original!==snapshot)return h(Card,null,head('Group changed'),txt('Reopen the group to check its latest details before editing.'),act('Review group',back));
  const changed=g&&(g.breed!==draft.breed||g.stage!==draft.stage||g.born!==born);
  const birthOK=born===''||born!==null&&born>='1900-01-01'&&born<=(g?.measurements[0]?.day||today);
  const countOK=Number.isInteger(desired)&&desired>=1&&desired<=999;
  const targetOK=Number.isFinite(number(draft.target))&&number(draft.target)<=999;
  const allowed=draft.name.trim()&&draft.breed&&draft.stage&&birthOK&&countOK&&targetOK&&
    (leaving<=0||draft.leaving.length===leaving);
  const submit=()=>save('growGroup',{id:draft.id,name:draft.name.trim(),breed:draft.breed,stage:draft.stage,
    count:desired,target:number(draft.target),born,leaving:leaving>0?draft.leaving:[]},()=>go('Growth',{id:draft.id}));
  return h(Stack,null,h(Title,null,g?'Edit group':'New group'),
    h(Card,null,field('Group or paddock name',draft.name,edit('name'),{maxLength:36}),
      numeric('Number of pigs',draft.count,edit('count'),true),
      !countOK?hint('Enter a whole number from 1 to 999.'):null,
      label('Breed'),choose(herd.types,draft.breed,edit('breed')),
      label('Stage'),choose(herd.stages,draft.stage,edit('stage')),
      numeric('Target kg per pig · optional',draft.target,edit('target')),
      !targetOK?hint('Enter a target of up to 999 kg.'):null,
      dateField('Birth date · optional',draft.date,edit('date')),
      !birthOK&&born?hint('Choose a birth date on or before '+fmt(g?.measurements[0]?.day||today)+'.'):null),
    leaving>0&&countOK?h(Card,null,head('Choose '+pigs(leaving)+' leaving'),hint('Their measurements stay in the group history.'),
      ...tape.active(g).map(a=>h(Check,{key:a.id,label:a.name,checked:draft.leaving.includes(a.id),
        onPress:()=>edit('leaving')(draft.leaving.includes(a.id)?draft.leaving.filter(i=>i!==a.id):[...draft.leaving,a.id])}))):null,
    changed&&g.feed?warning('Changing breed, stage or birth date clears this group’s draft ration. The current daily feed stays in place until you approve a new plan.'):null,
    act(g?'Save group':'Create group',submit,'primary',{disabled:!allowed}),act('Cancel',back,'secondary'),
    g?act('Archive group',()=>confirm('Archive '+g.name+'?','History will be kept. This group will be excluded from new plans. Review the current feed after archiving.','Archive',
      ()=>save('growArchive',{id:g.id,confirmed:true},()=>go('Growth'))),'ghost'):null);
}

// One bar per round with a zero baseline. Chart pages are by reading, not by day.
function Trend({model,onOpen}){
  const [span,setSpan]=useState('all'),[picked,pick]=useState('');
  const all=model.measurements,end=all.at(-1);
  if(!end)return hint('After two dates you’ll see a daily growth rate.');
  const rows=span==='all'?all:all.filter(r=>herd.days(r.day,end.day)<Number(span));
  let index=rows.findIndex(r=>r.day===picked);
  if(index<0)index=rows.length-1;
  const page=Math.floor((rows.length-1-index)/7);
  const group=rows.slice(Math.max(0,rows.length-7*(page+1)),rows.length-page*7);
  const selected=rows[index],max=Math.max(...rows.map(x=>x.kg),model.target||0,1);
  return h(Stack,{gap:10},
    choose([['all','All'],['28','28 days'],['90','90 days']],span,x=>{setSpan(x);pick('');}),
    h(View,{style:{flexDirection:'row',gap:5,height:92,alignItems:'flex-end',borderBottomWidth:1,borderColor:colors.line}},
      ...group.map(r=>h(Pressable,{key:r.day,onPress:()=>pick(r.day),accessibilityRole:'button',
        accessibilityLabel:fmt(r.day)+', '+kg(r.kg),accessibilityState:{selected:r===selected},
        style:{flex:1,height:92,alignItems:'center',justifyContent:'flex-end'}},
        h(View,{style:{width:'80%',maxWidth:38,height:Math.max(2,90*r.kg/max),borderTopLeftRadius:5,borderTopRightRadius:5,
          backgroundColor:r===selected?colors.green:'#bfc8a8'}})))),
    h(Row,{style:{justifyContent:'space-between'}},hint(fmt(group[0].day,false)),group.length>1?hint(fmt(group.at(-1).day,false)):null),
    head(kg(selected.kg)+' · '+fmt(selected.day)),
    hint(model.individual?selected.note:pigs(selected.sample)+' measured'),
    h(Row,null,act('Earlier',()=>pick(rows[index-1].day),'secondary',{disabled:!index}),
      act('Later',()=>pick(rows[index+1].day),'secondary',{disabled:index===rows.length-1})),
    onOpen?act('Open measurements',()=>onOpen(selected.day),'ghost'):null);
}
function Progress({model,today,onOpen}){
  const s=herd.stats(model,today);
  if(!s.now)return null;
  return h(Card,null,head(model.individual?'Estimated weight':'Group average'),
    metric(kg(s.now.kg)),hint('Latest · '+fmt(s.now.day)),
    s.rate!==null?txt((s.rate>0?'+':'')+s.rate+' g/day over '+s.interval+' days'):hint('Record another date to calculate daily growth.'),
    s.prev&&s.prev.sample!==s.now.sample?hint('The number of pigs measured changed between rounds.'):null,
    s.rate!==null&&s.rate<=0?hint('Check the measurements and discuss any poor growth with the keeper.'):null,
    model.target?hint('Target '+kg(model.target)+(s.gap===0?' reached':s.targetDate&&s.targetDate>=today?' · around '+fmt(s.targetDate)+' at this rate':' · '+kg(s.gap)+' to go')):null,
    h(Trend,{model,onOpen}));
}
function Group({g,today,go}){
  const id=g.id,animals=tape.list(g);
  return h(Stack,null,act('All groups',()=>go('Growth'),'ghost'),
    h(Card,{tone:'green'},context(g,today),act('Weigh pigs',()=>start(go,g,today)),
      act('Feed calculator',()=>go('Rations',{id,mode:'edit'}),'secondary')),
    h(Progress,{model:g,today,onOpen:day=>go('Growth',{mode:'round',id,day})}),
    h(Card,null,head('Individual pigs'),
      ...animals.map(a=>{
        const record=herd.last(tape.individual(g,a));
        return act(a.name+(a.left?' · left group':'')+'  ·  '+(record?kg(record.kg)+'  '+fmt(record.day,false):'No reading'),
          ()=>go('Growth',{mode:'pig',id,pig:a.id}),'secondary',{key:a.id});
      })),
    act('Edit group',()=>go('Growth',{mode:'edit',id}),'secondary'));
}
function Profile({g,animal:a,today,go,send}){
  const [name,setName]=useState(a.name),save=useSave(send);
  const model=tape.individual(g,a),id=g.id;
  const open=day=>go('Growth',{mode:'measure',id,pig:a.id,day,single:true});
  return h(Stack,null,act('Back to '+g.name,()=>go('Growth',{id}),'ghost'),h(Title,null,a.name),
    hint([g.breed,g.stage,a.left?'Left group':g.name].join(' · ')),
    a.left?null:act(tape.get(g,today,a.id)?'Edit today’s measurements':'Measure '+a.name,()=>open(today)),
    h(Progress,{model,today,onOpen:a.left?null:open}),
    a.left?null:h(Card,null,field('Name or ear tag',name,setName,{maxLength:32}),
      act('Save name',()=>save('growRename',{id,pig:a.id,name},()=>go('Growth',{id})),'secondary',
        {disabled:!name.trim()||name.trim()===a.name})));
}

function roundPigs(g,day){
  const row=tape.dayAt(g,day);
  return tape.list(g).filter(a=>row?.roster?row.roster.includes(a.id):!a.left);
}
function start(go,g,day,skip=[]){
  const row=tape.dayAt(g,day);
  const first=roundPigs(g,day).find(a=>!a.left&&!skip.includes(a.id)&&!tape.get(g,day,a.id));
  if(!first||(row&&!row.readings))return go('Growth',{id:g.id,day,mode:'round'});
  go('Growth',{id:g.id,day,mode:'measure',pig:first.id,skip});
}
function Round({g,today,params,go}){
  const [digits,setDigits]=useState(dateDigits(params.day||today));
  const day=readDate(digits),valid=day&&day<=today&&day>=(g.born||'1900-01-01');
  const roster=valid?roundPigs(g,day):[],row=valid?tape.dayAt(g,day):null;
  const remaining=roster.filter(a=>!a.left&&!tape.get(g,day,a.id));
  return h(Stack,null,h(Title,null,g.name),
    h(Card,{tone:'green'},dateField('Measurement date',digits,setDigits),
      !valid?hint('Choose a valid date from birth up to today.'):row&&!row.readings?
        hint('A group average exists on this date. Choose a different date for individual measurements.'):
        h(Stack,null,head((row?.sample||0)+' of '+roster.length+' measured'),
          row?txt('Estimated mean '+kg(row.kg)+' for this sample'):null,
          remaining.length?act(row?'Continue weighing':'Start weighing',()=>start(go,g,day)):null),
      row&&herd.last(g)?.day===day?h(Stack,{gap:6},
        row.sample!==g.count?hint('This sample covers '+row.sample+' of '+g.count+' pigs. Check it represents the group before planning feed.'):null,
        act('Calculate feed from this round',()=>go('Rations',{id:g.id,mode:'edit'}),'secondary')):null,
      act('Done',()=>go('Growth',{id:g.id}),'secondary')),
    valid&&(!row||row.readings)?h(Card,null,head('Measurements'),
      ...roster.map(a=>{
        const r=tape.get(g,day,a.id);
        return h(Stack,{key:a.id,gap:4},act(a.name+' · '+(r?kg(r.kg):a.left?'Left group':'Measure'),
          ()=>go('Growth',{mode:'measure',id:g.id,pig:a.id,day,single:true}),'secondary',{disabled:!!a.left}),
          r?hint(r.girth+' cm girth · '+r.length+' cm long'+(r.note?' · '+r.note:'')):null);
      })):null,
    h(Card,null,head('How it works'),hint('Estimated kg = 69.3 × girth² × length, converted to metres. Body shape and tape position affect the result. Use scales when accuracy matters.'),
      link('Large Black Pig Breeders Club','https://www.largeblackpigs.org.uk/frequently-asked-questions')));
}
function Weigh({g,animal:a,today,params,go,send}){
  const {day=today,skip=[],single=false}=params,id=g.id,pig=a.id;
  const roster=roundPigs(g,day),index=roster.findIndex(x=>x.id===pig);
  const row=tape.dayAt(g,day),old=tape.get(g,day,pig);
  const [original]=useState(()=>JSON.stringify([old,a.name]));
  const [name,setName]=useState(a.name),[note,setNote]=useState(old?.note||'');
  const [girth,setGirth]=useState(str(old?.girth)),[length,setLength]=useState(str(old?.length));
  const [details,setDetails]=useState(false);
  const save=useSave(send);
  const review=()=>go('Growth',{id,mode:'round',day});
  if(index<0||(row&&!row.readings)||original!==JSON.stringify([old,a.name])){
    return h(Card,null,head('Review this round'),hint('This pig or its measurements have changed. Reopen the round to check the latest details.'),act('View round',review));
  }
  const result=attempt(()=>tape.estimate(number(girth),number(length)));
  const nextSkip=[...skip,pig],more=!single&&roster.some(x=>!x.left&&!nextSkip.includes(x.id)&&!tape.get(g,day,x.id));
  const next=()=>more?start(go,g,day,nextSkip):review();
  const submit=()=>save('growMeasure',{id,pig,day,replace:!!old,girth:number(girth),length:number(length),name:name.trim(),note},next);
  const count=row?.sample||0;
  return h(Stack,null,
    h(Row,{style:{justifyContent:'space-between'}},label(g.name+' · '+(index+1)+' of '+roster.length),hint(fmt(day))),
    h(View,{style:{backgroundColor:colors.line,borderRadius:5,height:6}},
      h(View,{style:{height:6,borderRadius:5,width:(100*count/roster.length)+'%',backgroundColor:colors.green}})),
    h(Card,null,h(Title,null,a.name),
      h(Image,{source:require("assets/tape.png"),resizeMode:'contain',style:{width:'100%',aspectRatio:340/148,height:undefined}}),
      h(Stack,{gap:4},numeric('1   Heart girth (cm)',girth,setGirth),hint('Measure around the chest just behind the front legs.')),
      h(Stack,{gap:4},numeric('2   Body length (cm)',length,setLength),hint('Follow the back from the base of the ears to the root of the tail.')),
      result.value?h(Row,{style:{justifyContent:'space-between'}},label('Estimated weight'),metric(kg(result.value))):
        hint(girth&&length?result.error:'Enter both measurements to estimate weight.'),
      act(old?'Save correction':more?'Submit & next pig':'Submit & review',submit,'primary',{disabled:!result.value||!name.trim()}),
      act(details?'Hide name and notes':'Edit name, tag or notes',()=>setDetails(!details),'ghost'),
      details?h(Stack,null,field('Name or ear tag',name,setName,{maxLength:32}),field('Notes',note,setNote,{maxLength:200,multiline:true})):null),
    !single&&!old?act('Skip this pig',next,'secondary'):null,
    act('Review round or change date',review,'secondary'),
    old?act('Delete this reading',()=>confirm('Delete '+a.name+' on '+fmt(day)+'?','This will recalculate the average for that day. Approved feed instructions stay in place.','Delete',
      ()=>save('growDeleteReading',{id,pig,day,confirmed:true},review)),'ghost'):null);
}

function Rations(p){
  if(!access(p))return warning('Only leads can change daily rations.');
  const {db,params={},go}=p;
  const g=active(db).find(x=>x.id===params.id);
  if(params.id&&!g)return missing(go);
  if(g&&params.mode==='edit')return h(FeedForm,{...p,g,key:g.id});
  if(params.mode==='review')return h(Review,p);
  return h(Planner,p);
}
function contents(product,main,items=[]){
  return h(Stack,{gap:4},txt(kg(main)+' · '+product),...items.map(item=>h(Txt,{key:item.name},item.grams+' g · '+item.name)));
}
function FeedLine({line:l}){
  return h(Card,null,head(l.name+' · '+pigs(l.count)),metric(kg(l.kg)),contents(l.product,l.mainKg??l.kg,l.items),
    l.instructions?hint(l.instructions):null);
}
function Planner({db,go,today,send}){
  const groups=active(db),s=db.settings,once=s.once?.day===today?s.once:null;
  const draft=attempt(()=>herd.preview(groups,today)),save=useSave(send);
  const [show,setShow]=useState(false);
  const started=!!db.visits[today+'/am'];
  return h(Stack,null,h(Title,null,'Daily feed'),
    h(Card,{tone:'green'},label('Regular plan'),s.ready?metric(kg(s.am)+' daily'):head('No plan approved yet'),
      s.ready?txt(pigs(s.count)+' · '+s.type):hint('Set up a group for each ration. Approve the complete daily plan before anyone feeds.'),
      once?txt('Today only · '+kg(once.am)+' for '+pigs(once.count)):null,
      once&&!started?act('Cancel today’s change',()=>confirm('Return to the regular plan?','Today’s checklist will use '+kg(s.am)+'.','Use regular plan',
        ()=>save('growCancelDay',{day:today,confirmed:true},()=>go('Rations'))),'secondary'):null,
      s.ready?act(show?'Hide approved feed':'View approved feed',()=>setShow(!show),'secondary'):null),
    show?h(Stack,null,...(s.feeds||[]).map(line=>h(FeedLine,{key:line.id,line})),
      once?head('Today only'):null,...(once?.feeds||[]).map(line=>h(FeedLine,{key:'day'+line.id,line})),
      s.note?txt(s.note):null):null,
    groups.length?head('Plan the next feed'):null,
    groups.length?hint('New calculations are drafts. Review all groups before updating the checklist.'):null,
    ...groups.map(g=>{
      const {value:r,error}=attempt(()=>herd.ration(g,today));
      return h(Card,{key:g.id},context(g,today),r?
        h(Stack,{gap:6},label(r.manual?'Manual amounts':'Suggested amounts'),contents(r.product,r.mainKg,r.items),
          txt(kg(r.kg)+' daily · '+kg(r.week)+' weekly'),r.instructions?hint(r.instructions):null):
        hint(g.feed?error:'Add the feed type and daily rate.'),
        act(g.feed?'Adjust calculation':'Enter feed details',()=>go('Rations',{mode:'edit',id:g.id}),r?'secondary':'primary'),
        act('Open growth record',()=>go('Growth',{id:g.id}),'ghost'));
    }),
    draft.value?h(Card,{tone:'green'},label('Draft · '+pigs(draft.value.count)),metric(kg(draft.value.kg)+' per day'),
      hint(kg(herd.round(draft.value.kg*7,3))+' over seven days at this rate.'),
      act('Review daily plan',()=>go('Rations',{mode:'review'}))):groups.length?warning(draft.error):null,
    act('Add a group',()=>go('Growth',{mode:'edit'}),groups.length?'secondary':'primary'),
    act('Back to herd',()=>go('Growth'),'ghost'));
}

function feedDraft(g){
  const f=g.feed||{},manual=f.manual?.count===g.count?f.manual:null;
  return {
    method:f.method||(herd.last(g)?'curve':'fixed'),product:f.product||'',rate:str(f.rate),low:str(f.low),high:str(f.high),from:str(f.from),to:str(f.to),
    bag:str(f.bag||''),price:str(f.price||''),weaned:!!f.weaned,instructions:f.instructions||'',
    supplements:(f.supplements||[]).map((s,i)=>({...s,rate:str(s.rate),reduce:str(s.reduce||''),manual:str(manual?.grams[i]||'')})),
    manual:!!manual,base:str(manual?.baseKg)
  };
}
function feedValues(g,f,withManual){
  const supplements=f.supplements.map(s=>({name:s.name.trim(),rate:number(s.rate),basis:s.basis,enabled:s.enabled,reduce:number(s.reduce)}));
  return {
    product:f.product.trim(),method:f.method,weaned:f.weaned,rate:number(f.rate),low:number(f.low),high:number(f.high),from:number(f.from),to:number(f.to),
    bag:number(f.bag),price:number(f.price),instructions:f.instructions.trim(),supplements,
    ...(withManual&&f.manual?{manual:{count:g.count,baseKg:number(f.base),grams:f.supplements.map(s=>s.enabled?number(s.manual):0)}}:{})
  };
}
function FeedForm({g,go,today,send}){
  const [f,set]=useState(()=>feedDraft(g));
  const snapshot=JSON.stringify([g.name,g.count,g.feed,g.breed,g.stage,g.born,herd.last(g)]);
  const [original]=useState(snapshot);
  const save=useSave(send),back=()=>go('Rations');
  if(original!==snapshot)return h(Card,null,head('Group changed'),
    txt('Open the feed calculator again to review the latest figures.'),act('Review group',back));
  const patch=values=>set(old=>({...old,...values}));
  const edit=k=>v=>patch({[k]:v});
  const changeMethod=method=>{
    if(method!==f.method)patch({method,rate:'',low:'',high:'',from:'',to:'',weaned:false,manual:false});
  };
  const suggested=attempt(()=>herd.ration(g,today,feedValues(g,f,false)));
  const data=feedValues(g,f,true);
  const final=f.manual?attempt(()=>herd.ration(g,today,data)):suggested;
  const custom=()=>patch(f.manual?{manual:false}:{
    manual:true,base:str(suggested.value?.mainKg),supplements:f.supplements.map(s=>({...s,
      manual:s.enabled?str(number(s.rate)*(s.basis==='pig'?g.count:1)):''}))
  });
  const current=herd.last(g),byWeight=['curve','percent'].includes(f.method);
  function supplement(s,index){
    const update=(name,v)=>patch({supplements:f.supplements.map((item,i)=>i===index?{...item,[name]:v}:item),manual:false});
    return h(Card,{key:'s'+index},head('Supplement '+(index+1)),
      field('Product name',s.name,v=>update('name',v),{maxLength:48}),
      toggle('Include in this feed',s.enabled,()=>update('enabled',!s.enabled),'Turn off to keep the details for another day.'),
      numeric('Daily quantity in grams',s.rate,v=>update('rate',v),true),
      choose([['pig','Per pig'],['group','Whole group']],s.basis,v=>update('basis',v)),
      numeric('Main feed reduction in grams · optional',s.reduce,v=>update('reduce',v),true),
      hint('Only enter an agreed reduction for the whole group. Leave blank to keep the main feed unchanged.'),
      act('Remove supplement',()=>patch({supplements:f.supplements.filter((_,i)=>index!==i),manual:false}),'ghost'));
  }
  const r=suggested.value,chosen=final.value;
  return h(Stack,null,h(Title,null,'Feed calculator'),h(Card,{tone:'green'},context(g,today)),
    h(Card,null,field('Main feed type and product',f.product,edit('product'),{placeholder:'As shown on the bag',maxLength:48}),
      label('How is the rate given?'),choose([['curve','Weight chart'],['percent','% of weight'],['fixed','kg per pig'],['age','Age guide']],f.method,changeMethod),
      byWeight&&!current?h(Stack,{gap:6},hint('This method needs a tape estimate. Weigh the pigs or choose kg per pig for an agreed allowance.'),
        act('Weigh pigs',()=>confirm('Open weighing?','Unsaved feed details will be cleared.','Go to weighing',()=>start(go,g,today)),'secondary')):null,
      f.method==='curve'?h(Stack,null,hint('Copy the two rows on either side of the group average. Check the feed supplier allows estimates between rows.'),
        numeric('Lower liveweight (kg)',f.low,edit('low')),numeric('Daily kg per pig at lower weight',f.from,edit('from')),
        numeric('Upper liveweight (kg)',f.high,edit('high')),numeric('Daily kg per pig at upper weight',f.to,edit('to'))):
      f.method==='percent'?h(Stack,null,numeric('Daily % of liveweight',f.rate,edit('rate')),hint('Use the product label or your nutritionist’s rate for the product as fed.')):
      f.method==='fixed'?numeric('Agreed kg per pig per day',f.rate,edit('rate')):
        h(Stack,null,hint('For growing traditional breeds with a known birth date. This guide uses one pound daily for each four weeks of age, capped at five pounds. Confirm suitability for this group.'),
          toggle('Weaned at 8 to 12 weeks',f.weaned,()=>patch({weaned:!f.weaned})),link('Marriage’s feeding guide · page 2',herd.guide)),
      numeric('Bag size (kg) · optional',f.bag,edit('bag')),numeric('Bag price (£) · optional',f.price,edit('price'))),
    head('Supplements'),hint('Use approved rates and check compatibility with the main feed. Editing supplements resets manual amounts.'),
    ...f.supplements.map(supplement),
    f.supplements.length<maxItems?act('Add supplement',()=>patch({manual:false,supplements:[...f.supplements,
      {enabled:true,name:'',basis:'pig',rate:'',reduce:'',manual:''}]}),'secondary'):null,
    field('Instructions for the feeder · optional',f.instructions,edit('instructions'),{multiline:true,maxLength:240,placeholder:'How to mix and serve'}),
    r?h(Card,{tone:'green'},label('Suggested for '+pigs(g.count)),metric(kg(r.kg)+' daily'),contents(r.product,r.mainKg,r.items),
      txt('About '+kg(r.per)+' per pig'),hint(r.explain),
      r.suggested.reduction?hint('Main feed reduced by '+r.suggested.reduction+' g for the group.'):null):
      warning(f.product.trim()?suggested.error:'Enter the main feed and approved rates for a suggestion.'),
    g.feed?.manual&&g.feed.manual.count!==g.count?warning('Head count has changed. Review the manual amounts before saving.'):null,
    r||f.manual?h(Card,null,toggle('Enter my own amounts',f.manual,custom,'Override the calculated amounts for the whole group.'),
      f.manual?h(Stack,null,numeric('Final main feed (kg)',f.base,edit('base')),
        ...f.supplements.map((s,i)=>s.enabled?h(Field,{key:'override'+i,label:(s.name||'Supplement')+' (grams)',value:s.manual,
          keyboardType:'number-pad',maxLength:8,onChangeText:v=>patch({supplements:f.supplements.map((item,k)=>i===k?{...item,manual:v}:item)})}):null),
        chosen?head('Your total · '+kg(chosen.kg)):hint(final.error)):null,
      chosen?hint('Seven days at this rate · '+kg(chosen.week)+' total'+
        (chosen.bag?' · '+herd.round(chosen.mainWeek/chosen.bag,2)+' bags of main feed':'')+
        (chosen.cost!==null?' · £'+chosen.cost.toFixed(2)+' for main feed':'')+'.'):null):null,
    hint('This saves a draft. Check and approve all groups to update the daily checklist.'),
    act(f.manual?'Save my amounts':'Use suggested amounts',()=>save('growFeed',{id:g.id,feed:data},back),'primary',{disabled:!chosen}),
    act('Cancel',back,'secondary'));
}
function Review({db,go,today,send}){
  const groups=active(db),s=db.settings,started=!!db.visits[today+'/am'];
  const save=useSave(send),back=()=>go('Rations');
  const draft=attempt(()=>herd.preview(groups,today)),plan=draft.value;
  const [snapshot]=useState(()=>JSON.stringify([today,groups,s,started]));
  const [duration,setDuration]=useState('regular'),[confirmed,setConfirmed]=useState(false);
  if(!plan||snapshot!==JSON.stringify([today,groups,s,started]))return h(Card,null,
    head('Review the latest plan'),hint(draft.error||'The details have changed.'),act('Back to daily feed',back));
  const allowOnce=s.ready&&plan.count===s.count&&!started;
  const once=allowOnce&&duration==='today';
  const warnings=[];
  for(const g of groups){
    const latest=herd.last(g);
    if(['curve','percent'].includes(g.feed.method)&&latest){
      if(herd.days(latest.day,today)>14)warnings.push(g.name+' · latest weight '+fmt(latest.day)+'. Check it is still suitable.');
      if(latest.sample!==g.count)warnings.push(g.name+' · '+latest.sample+' measured for '+pigs(g.count)+'. Check this average.');
    }
  }
  if(s.ready&&s.count!==plan.count)warnings.push('The head count has changed. Check each pig appears once.');
  const submit=()=>save('growApply',{plan,confirmed,...(once?{onlyDay:today}:{})},()=>go('Today'));
  return h(Stack,null,h(Title,null,'Review daily plan'),
    h(Card,{tone:'green'},label('One daily feed · '+pigs(plan.count)),metric(kg(plan.kg)),
      s.ready?hint('Current regular amount · '+kg(s.am)+' for '+pigs(s.count)):null,
      started?txt('Today’s visit has started. These changes apply from the next unstarted feed.'):null),
    ...plan.lines.map(line=>h(FeedLine,{key:line.id,line})),
    ...warnings.map((v,i)=>h(Card,{key:i,tone:'warn'},txt(v))),
    h(Card,null,head('When to use this plan'),
      allowOnce?choose([['regular','Every day'],['today','Today only']],duration,x=>{setDuration(x);setConfirmed(false);}):null,
      hint(once?'The regular '+kg(s.am)+' plan returns tomorrow.':'The new daily plan stays in place until changed. It replaces any one-off plan for an unstarted feed.'),
      hint('Check product quantities, supplements and meal frequency with the feed supplier or adviser. Every pig needs access to feed.'),
      toggle('I’ve checked the groups, products and amounts',confirmed,()=>setConfirmed(!confirmed)),
      act(once?'Apply for today only':'Approve daily plan',submit,'primary',{disabled:!confirmed}),act('Back to daily feed',back,'secondary')));
}

module.exports={Growth,Rations};

},
"Team":function(module,exports,require){
'use strict';
const {Alert,Image,Share}=require("web-src/ui");
const {React,h,Stack,Row,Card,Title,Heading,Label,Txt,Hint,Button,Field,Chip,Check,Icon,colors,uid}=require("web-src/ui");
const {useState}=React;
function Start({db,send,go,solo}){
 const settings=db.settings;
 const [name,nameTo]=useState(settings.lead==='Duty lead'?'':settings.lead);
 const [tel,telTo]=useState(settings.tel);
 const [notes,notesTo]=useState(settings.note);
 const [today,todayTo]=useState(true);
 const [manual,manualTo]=useState(false);
 const [type,typeTo]=useState(settings.type);
 const [count,countTo]=useState('');
 const [kg,kgTo]=useState('');
 const [busy,busyTo]=useState(false);
 async function save(){
   if(busy)return;
   busyTo(true);
   const base={lead:name,tel,note:notes,today};
   try{
     if(await send(manual?'setup':'prepareHerd',manual?{...base,type,count:Number(count),am:Number(kg.replace(',','.'))}:base))
       go(manual?'Today':'Growth');
   }finally{busyTo(false)}
 }
 if(settings.ready||settings.planning)return h(Stack,null,
   h(Title,null,'Farm settings'),
   h(Button,{label:'Pig groups & weights',onPress:()=>go('Growth')}),
   h(Button,{label:'Feed plan',onPress:()=>go('Rations')}),
   h(Button,{label:'Lead & contacts',onPress:()=>go('Contacts')}));
 return h(Stack,{gap:15},
   h(Title,null,'Set up the farm'),
   h(Txt,null,'One feed a day. You decide the ration and who is on duty.'),
   h(Card,null,h(Field,{label:'Duty lead',value:name,onChangeText:nameTo,placeholder:'Your name',maxLength:24,autoCapitalize:'words'}),
     h(Field,{label:solo?'Your phone (optional)':'Urgent contact number',value:tel,onChangeText:telTo,placeholder:'Mobile or landline',keyboardType:'phone-pad',maxLength:25}),
     h(Check,{label:'I’m feeding today',checked:today,onPress:()=>todayTo(!today)})),
   h(Card,null,h(Heading,null,'First feed plan'),
     h(Check,{label:'Plan by pig group',hint:'Add your pigs, measurements and bag instructions.',checked:!manual,onPress:()=>manualTo(false)}),
     h(Check,{label:'Enter an agreed total',hint:'Start with a known daily amount. You can add pig groups later.',checked:manual,onPress:()=>manualTo(true)}),
     manual?h(Stack,null,
      h(Field,{label:'Number of pigs',value:count,onChangeText:countTo,keyboardType:'number-pad'}),
      h(Field,{label:'Feed product',value:type,onChangeText:typeTo,maxLength:48}),
      h(Field,{label:'Whole herd per day (kg)',value:kg,onChangeText:kgTo,keyboardType:'decimal-pad'})):null,
     h(Field,{label:'Notes for feeders',value:notes,onChangeText:notesTo,placeholder:'Where to find the feed and what to check',multiline:true,maxLength:500})),
   h(Button,{label:manual?'Save daily feed':'Continue to pigs',onPress:save,disabled:busy||!name.trim()||(!solo&&!tel.trim())}));
}
function Member({person,me,send,go,online,solo,command,toast}){
 const [edit,set]=useState(false);
 const [name,rename]=useState(person.name);
 const [code,show]=useState('');
 const [busy,waiting]=useState(false);
 async function invite(){
  waiting(true);show('');
  try{const v=await command('invite',{memberId:person.id}); if(v?.code)show(v.code)}finally{waiting(false)}
 }
 function confirmInvite(){
  Alert.alert('Give full lead access?', 'This code opens private contacts, reports and feed controls. Share it only with another trusted admin. Lead devices use the same duty account.',[{text:'Cancel',style:'cancel'},{text:'Create code',onPress:invite}]);
 }
 function revoke(){
  Alert.alert('Sign out '+person.name+'?', 'Their unused code is cancelled. Their phone will lose access on its next sync. Their place on the rota stays the same.',[
   {text:'Cancel',style:'cancel'},{text:'Revoke',style:'destructive',onPress:async()=>{if(await command('revoke',{memberId:person.id})){show('');toast('Access revoked')}}}]);
 }
 async function share(){
   try{await Share.share({message:'Clay Lane Pigs · '+person.name+'\nYour one-use sign-in code is '+code+'. It expires in 24 hours. Keep this private.'})}catch{toast('Could not open sharing.')}
 }
 const self=me.id===person.id;
 return h(Card,null,h(Row,{style:{justifyContent:'space-between'}},
    h(Heading,null,person.name),h(Hint,null,self?'Lead':'Feeder')),
    edit?h(Stack,null,h(Field,{label:'Name',value:name,onChangeText:rename,maxLength:24}),
     h(Button,{label:'Save name',onPress:async()=>{if(await send('member',{id:person.id,name,days:person.availability}))set(false)}})):null,
    h(Row,null,h(Chip,{label:'Availability',onPress:()=>go('Rota',{memberId:person.id})}),
      h(Chip,{label:edit?'Cancel':'Rename',onPress:()=>{rename(person.name);set(!edit)}})),
    !solo?h(Stack,{gap:7},
      h(Button,{label:self?'Link another lead device':'Create sign-in code',icon:'lock-closed',tone:'secondary',disabled:!online||busy,onPress:self?confirmInvite:invite}),
      !self?h(Button,{label:'Revoke access',tone:'ghost',onPress:revoke,disabled:!online||busy}):null,
      code?h(Card,{tone:'green'},h(Label,null,'One use · valid for 24 hours'),h(Txt,{selectable:true,style:{fontVariant:['tabular-nums'],fontWeight:'600'}},code),
        h(Button,{label:'Share privately',icon:'share',onPress:share}),h(Button,{label:'Hide',tone:'ghost',onPress:()=>show('')})):null):null);
}
function Team(p){
 const [name,toName]=useState('');
 const [busy,wait]=useState(false);
 async function add(){
  if(busy)return;
  wait(true);
  try{if(await p.send('member',{id:uid('m'),name,days:[]}))toName('')}finally{wait(false)}
 }
 return h(Stack,{gap:14},h(Title,null,'People'),
  h(Hint,null,p.solo?'Practice names and duties disappear when you exit.':'Set availability before assigning the rota. Each code can be used in one browser or Home Screen app. Creating another cancels the previous unused code.'),
  h(Card,null,h(Field,{label:'New feeder',value:name,onChangeText:toName,maxLength:24,placeholder:'Name',autoCapitalize:'words'}),
   h(Button,{label:'Add feeder',icon:'person-add',onPress:add,disabled:busy||!name.trim()})),
  p.db.members.map(person=>h(Member,{key:person.id,...p,person})));
}
const reviewTypes={
 tick:['Visit check','History'],finish:['Feed log','History'],note:['Feeder note','History'],
 report:['Unsent report','Inbox'],claim:['Report acknowledgement','Inbox'],resolve:['Report resolution','Inbox'],
 availabilityDate:['Availability','Rota'],member:['Weekly availability','Rota'],apply:['Suggested duties','Rota'],assign:['Assigned duty','Rota'],
 lead:['Contact details','Contacts'],settings:['Feed instructions','Notes'],instructions:['Feeder notes','Notes'],
 setup:['Farm setup','Start'],prepareHerd:['Farm setup','Start'],growGroup:['Pig group','Growth'],
 growMeasure:['Tape measurements','Growth'],growDeleteReading:['Measurement removal','Growth'],growRename:['Pig name','Growth'],
 growRestore:['Group restoration','Growth'],growArchive:['Archived group','Growth'],growFeed:['Ration draft','Rations'],
 growApply:['Feed plan','Rations'],growCancelDay:['One-day plan','Rations']
};
const when=d=>d?new Date(d.slice(0,10)+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
function ReviewItem({item,db,ack,go}){
 const {action,payload:p,reason}=item;
 const [title,screen]=reviewTypes[action]||['Saved change','Today'];
 const [details,toggle]=useState(false);
 const g=db.groups?.find(x=>x.id===p.id);
 const pig=g?.pigs?.find(x=>x.id===p.pig);
 const dated=p.day||p.key||p.start||p.onlyDay||p.from;
 const caption=[when(dated),p.end&&p.end!==p.from?'to '+when(p.end):'',g?.name,pig?.name].filter(Boolean).join(' · ');
 const summary=[
   action==='tick'?['Pigs fed','Water flowing','Pigs seen','Fence working'][p.index]+' · '+(p.value?'checked':'unchecked'):'',
   action==='finish'?p.actual+' kg recorded · '+p.kg+' kg planned':'',
   action==='report'?(p.urgent?'Urgent':'Routine')+' · '+p.kind:'',
   action==='availabilityDate'?({yes:'Available',off:'Unavailable',usual:'Use weekly pattern'})[p.choice]:'',
   action==='member'?(p.days?.map(d=>['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][Number(d[0])-1]).join(', ')||'No usual days'):'',
   action==='growMeasure'?p.girth+' cm girth · '+p.length+' cm long':'',
   action==='growApply'?p.plan.kg+' kg for '+p.plan.count+' pigs':'',
   p.feed?.product,p.name,p.text,p.note,p.resolution
 ].filter(Boolean).join('\n');
 const remove=()=>Alert.alert('Remove this saved copy?', 'Only remove it after checking the shared record. This will not resend the change.',[
   {text:'Keep copy',style:'cancel'},{text:'Remove copy',style:'destructive',onPress:()=>ack(item.id)}]);
 return h(Card,{tone:'warn'},
   h(Heading,null,title),
   caption?h(Label,null,caption):null,
   summary?h(Txt,{selectable:true},summary):null,
   p.photo?h(Image,{source:{uri:p.photo},style:{width:'100%',height:200},resizeMode:'contain',accessibilityLabel:'Photo saved with this report'}):null,
   h(Hint,null,reason),
   action==='report'?h(Button,{label:'Contact an admin',icon:'call',onPress:()=>go('Contacts')}):null,
   h(Button,{label:'Check current record',tone:'secondary',onPress:()=>go(screen,screen==='Rota'&&['availabilityDate','member'].includes(action)?{availability:true,memberId:p.id}:{})}),
   h(Button,{label:details?'Hide full details':'Show full details',tone:'ghost',onPress:()=>toggle(!details)}),
   details?h(Txt,{selectable:true},JSON.stringify(p,(k,v)=>k==='photo'?undefined:v,2)):null,
   h(Button,{label:'Checked and dealt with',tone:'secondary',onPress:remove}));
}
function Review({session,ack,go}){
 return h(Stack,null,h(Title,null,'Check changes'),
 h(Hint,null,'These changes were not applied. Compare them with the current records. Never repeat a feed to fix a missing entry.'),
 session.review.map(item=>h(ReviewItem,{key:item.id,item,db:session.db,ack,go})),
 !session.review.length?h(Button,{label:'Back to today',onPress:()=>go('Today')}):null);
}
module.exports={Start,Team,Review};

},
"Care":function(module,exports,require){
'use strict';

const {React,h,Stack,Row,Card,Title,Heading,Label,Txt,Hint,Button,Field,Chip,colors,uid}=require("web-src/ui");
const {useState,useRef}=React;
const {Image,Linking}=require("web-src/ui");
const Picker=require("web-src/photos");
const {ImageManipulator,SaveFormat}=require("web-src/photos");
const {kinds}=require("core/operations");

const guideFor=lead=>[
  ['Off feed or standing apart','appetite sick quiet isolated not eating shivering lethargic refuses',
   'Count the pigs. Watch which one hangs back and whether it can get to feed and water. Check movement and breathing.',
   lead?'Note when the change started and how many pigs are affected. Sudden painful movement and refusal to eat can indicate foot and mouth disease.':'Call the duty lead promptly. Explain when the change started and how many pigs are affected.'],
  ['Limping or unable to stand','feet legs hooves lame down foot blisters swollen lameness',
   'Look for a swollen joint or sore foot. Do not force a pig to stand or walk.',
   lead?'Severe pain or inability to stand needs emergency veterinary care. Sudden lameness may indicate foot and mouth disease even without blisters.':'Call the duty lead now. Describe how the pig is moving. Severe pain or inability to stand needs emergency veterinary care.'],
  ['Breathing hard or coughing','cough panting wheezing nose discharge lungs breathless',
   'Watch at rest. Look for rapid or difficult breathing, coughing or discharge and check for heat stress.',
   'Call the lead now. A pig struggling for breath needs emergency veterinary care. Report how many pigs are affected.'],
  ['Diarrhoea or vomiting','scour scours poo loose dung dehydration sick weak',
   'Note which pigs are sick, when it began, whether they drink and whether they look weak. Check water flow.',
   'Call the duty lead to arrange veterinary advice. Collapse or severe weakness is an emergency. Follow the farm hygiene plan.'],
  ['Wounds, bleeding or tail bites','cut bitten bite ears blood fighting injury injuries',
   'Look for torn skin, damage to ears and tails, or repeated biting. Identify the pig and pen from a safe position.',
   'Call the lead now. Serious injury or heavy bleeding needs emergency veterinary care. Leave handling and separation to trained people.'],
  [lead?'Notifiable disease signs':'Serious or unusual signs','foot mouth swine fever notifiable apha asf red ears death dead blisters lame lameness weakness collapse',
   lead?'Foot and mouth can cause sudden limping, refusal to move or feed, and sometimes blisters on the feet, snout or tongue. African swine fever can cause sudden death, fever, profound weakness or dark red ears.':'Look from a safe distance for sudden weakness, refusal to move, blisters, dark red ears or a pig that has died unexpectedly.',
   lead?'Follow the farm emergency plan and note which pigs are affected.':'Call the duty lead immediately. If there is no answer, call the backup straight away. Say which pigs, where, what you saw and when. You do not need to diagnose the problem.'],
  ['No water or a blocked drinker','drinkers water supply frozen pipe dry trough thirsty dehydration salt poisoning',
   'Check flow at every drinker. Look for frozen pipes, leaks and obstructions. Make sure the pigs can reach clean water.',
   'Call the lead immediately. Follow the water failure plan. After possible prolonged deprivation or if the time is unknown, get urgent veterinary advice on safe rehydration before allowing unrestricted drinking.','Water supply'],
  ['Heat, shade or shelter','summer hot panting heatstroke stress wallow shade cold bedding',
   'Look for panting or distress. Check drinking water, shade, a wallow in hot weather and a dry lying area.',
   'Tell the lead promptly about unsuitable conditions. Difficulty breathing or collapse needs emergency veterinary care.','Gate or shelter'],
  ['Feed and headcount','feed pellets scraps trough count missing ration kitchen',
   'Count the pigs. Check today’s instructions and the feed record before giving anything. Watch that all pigs can eat.',
   'Feed once a day at Clay Lane. Never feed kitchen scraps, including vegetable peelings. Call the lead if a pig is missing or the ration is unclear.','Feed'],
  ['Fences, gates or a missing pig','escape escaped loose latch wire boundary fence missing',
   'Recount from a safe place. Check the gate and look for gaps or broken wires. Keep clear of electric fencing.',
   'Call the lead immediately for an escape or damaged boundary. Give the location and last sighting. Choose “Missing pig” if a pig is unaccounted for.','Electric fence'],
  ['Boots, hands and equipment','hygiene wash gel disinfect visitors biosecurity',
   'Use designated boots and clean equipment. Clean and disinfect boots on arrival and departure using the farm procedure.',
   'Wash hands with soap and running water after contact and before eating. Hand gel alone is insufficient.','Other'],
  ['Medicines and treatment records','vet antibiotic wormer medication prescription doses withdrawal health plan',
   'Follow the herd health plan. Give the lead the pig’s identity, location, signs and time of onset.',
   'Only trained, authorised people should treat pigs following veterinary directions. Never guess doses or use leftovers. The keeper must record treatment in the official medicines record.']
];
const sources=[
  ['Pig welfare code for England','https://www.gov.uk/government/publications/pigs-on-farm-welfare/caring-for-pigs'],
  ['Notifiable diseases','https://www.gov.uk/government/collections/notifiable-diseases-in-animals'],
  ['Foot and mouth disease','https://www.gov.uk/guidance/foot-and-mouth-disease'],
  ['African swine fever','https://www.gov.uk/guidance/african-swine-fever-how-to-spot-and-report-the-disease'],
  ['Safe water restoration','https://nadis.org.uk/disease-a-z/pigs/salt-poisoningwater-deprivation/'],
  ['Farm hygiene','https://www.gov.uk/government/publications/farm-visits-avoiding-infection/avoiding-infection-on-farm-visits-advice-for-the-public']
];
const isLead=p=>p.lead===true && p.me?.role==='lead' && p.me.id==='m0';
const routineEnquiries='Only the duty lead or someone they authorise may make routine enquiries to outside agencies for the farm.';
function DiseaseAdvice({app}){
  if(!isLead(app))return null;
  return h(Card,{tone:'warn',gap:6},
    h(Heading,null,'Suspected notifiable disease'),
    h(Txt,null,'If you suspect a notifiable disease such as swine fever or foot and mouth, you must phone APHA immediately. An app report does not notify APHA.'),
    h(Button,{label:'Lead contacts',tone:'secondary',icon:'call-outline',onPress:()=>app.go('Contacts')}));
}
function openURL(url,toast){
  return Linking.openURL(url).catch(()=>toast('Could not open that on this phone. Check your connection or use the number shown.'));
}
function phone(tel){
  if(typeof tel!=='string'||!/^\+?[0-9() -]+$/.test(tel))return '';
  const digits=tel.replace(/\D/g,'');
  if(digits.length<7||digits.length>15||/^(?:0044|44)?0?(?:3000(?:200301|600704)|3003038268)$/.test(digits))return '';
  return tel.replace(/[() -]/g,'').replace(/^(?:\+44|0044)0?/,'+44');
}
function phoneAction(c,toast,key,tone='secondary'){
  const num=phone(c.tel);
  if(!num)return null;
  return h(Button,{key,label:'Call '+c.name+' · '+c.tel,onPress:()=>openURL('tel:'+num,toast),tone,icon:'call-outline'});
}
function AdminCalls(p){
  const {db,toast,urgent=false,solo=false,practice=false}=p;
  const feeder=!isLead(p)&&!solo;
  const s=db.settings,contacts=[{name:s.lead||'Duty lead',tel:s.tel},{name:s.backup||'Backup admin',tel:s.backupTel},...(s.admins||[])];
  if(practice)return h(Card,{tone:'green'},
    feeder&&h(Heading,null,contacts[0].name+' · Duty lead'),
    feeder&&h(Txt,null,'For urgent concerns, call the duty lead. If there is no answer, call the backup.'),
    h(Hint,null,'Practice only. No calls or alerts will be sent.'));
  const available=contacts.filter((c,i)=>phone(c.tel)&&!(solo&&urgent&&i===0));
  return h(Card,{tone:urgent?'warn':'green'},
    h(Label,null,urgent?(feeder?'Call the duty lead now':'Get help now'):'Urgent help'),
    h(Heading,null,contacts[0].name+' · Duty lead'),
    !phone(s.tel)&&!solo&&h(Hint,null,'No duty number saved. Use your usual contact route or call the backup.'),
    available.map((c,i)=>phoneAction(c,toast,i,feeder&&c===contacts[0]?'primary':'secondary')),
    h(Hint,null,solo?'Follow your emergency plan. Contact a backup admin for help if needed. Give the location, pig and time.':'If there is no answer, call the next admin straight away. Give the location, pig and time. Follow the farm emergency plan.'),
    !!s.location&&h(Txt,null,s.location));
}
function Nav({go,db,me,...rest}){
  const lead=isLead({...rest,me});
  const count=db.issues.filter(i=>!i.resolved&&(lead||i.by===me.id)).length;
  return h(Stack,null,
    h(Button,{label:rest.solo?'Log an issue':'Raise an issue',onPress:()=>go('Report'),icon:'add-circle-outline'}),
    h(Row,null,
      h(Button,{label:(rest.solo?'Issue log':lead?'Inbox':'My reports')+(count?' · '+count:''),onPress:()=>go('Inbox'),tone:'secondary',icon:'mail-outline'}),
      h(Button,{label:'Contacts',onPress:()=>go('Contacts'),tone:'secondary',icon:'people-outline'})));
}
function Care(p){
  const [query,setQuery]=useState(''),[active,setActive]=useState(null),[refs,setRefs]=useState(false);
  const lead=isLead(p);
  const words=query.toLowerCase().trim().split(/\s+/);
  const found=guideFor(lead).filter(([title,tags])=>words.every(w=>(title+' '+tags).toLowerCase().includes(w)));
  return h(Stack,{gap:14},
    h(Title,null,'Pig care'),
    !lead&&h(Txt,null,'Report concerns to the duty lead. Describe what you see. For urgent help, phone the lead now.'),
    h(Nav,p),
    h(Card,{tone:'green'},
      h(Field,{label:'What have you noticed?',placeholder:'Try limping, scours or water',value:query,onChangeText:setQuery,autoCorrect:false,clearButtonMode:'while-editing'}),
      h(Hint,null,'Use the herd health plan. A pig that collapses, cannot stand, struggles to breathe or has a serious injury needs emergency veterinary help. Call the lead immediately.')),
    !found.length&&h(Txt,null,'Try a shorter search or phone the lead.'),
    found.map(([title,tags,check,act,kind='Pig health'])=>{
      const expanded=active===title;
      return h(Card,{key:title,gap:8},
        h(Button,{label:title,tone:'ghost',icon:expanded?'chevron-up-outline':'chevron-down-outline',onPress:()=>setActive(expanded?null:title)}),
        expanded&&h(Stack,null,
          h(Label,null,'What to check'),h(Txt,null,check),
          h(Label,null,'What to do'),h(Txt,null,act),
          lead&&['Off feed or standing apart','Limping or unable to stand','Notifiable disease signs'].includes(title)&&h(DiseaseAdvice,{app:p}),
          !lead&&kind==='Pig health'&&h(Button,{label:'Duty lead contacts',icon:'call-outline',onPress:()=>p.go('Contacts',{urgent:true})}),
          h(Button,{label:p.solo?'Log on this phone':'Report to the lead',tone:'secondary',icon:'alert-circle-outline',onPress:()=>p.go('Report',{kind,urgent:!['Feed','Other'].includes(kind)})})));
    }),
    h(AdminCalls,p),
    h(Hint,null,'Quick reference for England. Guidance is available offline.'),
    lead&&h(Card,null,
      h(Button,{label:'Guidance sources',tone:'ghost',onPress:()=>setRefs(!refs)}),
      refs&&sources.map(([label,url])=>h(Button,{key:label,label,icon:'open-outline',tone:'secondary',onPress:()=>openURL(url,p.toast)}))));
}
function validPhoto(uri){
  return typeof uri==='string'&&uri.length<=170000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(uri);
}
async function preparePhoto(asset){
  if(!asset?.uri||!(asset.width>0&&asset.height>0)||asset.width*asset.height>65000000)throw Error('Choose a smaller photo.');
  const {width,height,uri}=asset;
  const axis=width>=height?'width':'height';
  const ctx=ImageManipulator.manipulate(uri);
  try{
    for(const [side,compress] of [[960,.72],[720,.63],[512,.59],[360,.51]]){
      ctx.resize({[axis]:Math.min(side,Math.max(width,height))});
      const rendered=await ctx.renderAsync();
      try{
        const jpeg=await rendered.saveAsync({base64:true,compress,format:SaveFormat.JPEG});
        const result='data:image/jpeg;base64,'+jpeg.base64;
        if(validPhoto(result))return result;
      }finally{rendered.release?.();}
    }
    throw Error('The image is too large.');
  }finally{ctx.release?.();}
}
function Photo({photo}){
  if(!validPhoto(photo))return null;
  return h(Image,{source:{uri:photo},resizeMode:'contain',style:{width:'100%',height:220,borderRadius:12,backgroundColor:colors.oat},accessibilityLabel:'Issue photo',accessible:true});
}
function Report(p){
  const [kind,select]=useState(kinds.includes(p.params?.kind)?p.params.kind:'Pig health');
  const [urgent,priority]=useState(!!p.params?.urgent);
  const [details,setDetails]=useState(''),[photo,setPhoto]=useState('');
  const [prep,setPrep]=useState(false),[busy,setBusy]=useState(false);
  const sending=useRef(false),token=useRef(0);
  function clear(){token.current++;setPhoto('');setPrep(false);}
  async function attach(camera){
    const version=++token.current;
    setPrep(true);
    try{
      if(camera&&!(await Picker.requestCameraPermissionsAsync()).granted){
        p.toast('Allow camera access in Settings, choose a photo or send without one.');
        return;
      }
      const options={mediaTypes:['images'],quality:1,allowsEditing:false,exif:false};
      const pick=await (camera?Picker.launchCameraAsync(options):Picker.launchImageLibraryAsync(options));
      if(pick.canceled||version!==token.current)return;
      const ready=await preparePhoto(pick.assets[0]);
      if(version===token.current)setPhoto(ready);
    }catch{
      if(version===token.current)p.toast('Could not prepare the photo. Try a smaller one or continue without it.');
    }finally{
      if(version===token.current)setPrep(false);
    }
  }
  async function save(){
    if(prep||sending.current)return;
    if(!details.trim())return p.toast('Describe the issue first.');
    sending.current=true;
    setBusy(true);
    try{
      const ok=await p.send('report',{id:uid('p'),kind,urgent,text:details.trim(),photo,key:p.today+'/am'});
      if(ok){if(urgent||(!p.solo&&!p.online))p.go('Contacts',{urgent:true});else p.go('Inbox');}
    }finally{sending.current=false;setBusy(false);}
  }
  return h(Stack,{gap:14},
    h(Title,null,p.solo?'Log an issue':'Raise an issue'),
    h(Hint,null,p.practice?'Reports go to the duty lead. Switch to Lead to review this practice report. No notification will be sent.':p.solo?'Only this phone keeps the record. Nobody else receives an alert.':'Reports go to the duty lead. For urgent help, phone now.'),
    h(Row,null,...['Routine','Urgent'].map((label,index)=>h(Chip,{key:label,label,selected:urgent===!!index,onPress:()=>priority(!!index)}))),
    !p.solo&&!p.online&&h(Card,{tone:'warn'},h(Txt,null,'Offline. A saved report stays on this phone until it syncs. Call the duty lead for urgent help.')),
    (urgent||(!p.solo&&!p.online))&&h(AdminCalls,{...p,urgent:true}),
    kind==='Pig health'&&(isLead(p)?h(DiseaseAdvice,{app:p}):h(Txt,null,'Describe what you saw, which pigs were affected and when. You do not need to diagnose the problem.')),
    h(Card,null,
      h(Label,null,'Type of issue'),
      h(Row,null,kinds.map(k=>h(Chip,{key:k,label:k,selected:kind===k,onPress:()=>select(k)}))),
      h(Field,{label:'What happened?',value:details,multiline:true,maxLength:500,placeholder:'Which pig, where and when?',onChangeText:setDetails}),
      h(Label,null,'Optional photo'),
      !!photo&&h(Photo,{photo}),
      prep&&h(Hint,null,'Preparing photo…'),
      !photo&&!prep&&h(Row,null,
        h(Button,{label:'Camera',tone:'secondary',icon:'camera-outline',disabled:busy,onPress:()=>attach(true)}),
        h(Button,{label:'Photos',tone:'secondary',icon:'images-outline',disabled:busy,onPress:()=>attach(false)})),
      (prep||!!photo)&&h(Button,{label:prep?'Continue without photo':'Remove photo',tone:'ghost',disabled:busy,onPress:clear}),
      h(Hint,null,'Keep faces and personal information out of photos.')),
    h(Button,{label:p.practice?'Save practice report':p.solo?'Save on this phone':p.online?'Send to duty lead':'Save to send later',disabled:prep||busy,tone:urgent?'danger':'primary',onPress:save}),
    h(Button,{label:'Cancel',tone:'ghost',disabled:busy,onPress:()=>{clear();p.go('Care');}}),
    !urgent&&p.online&&h(AdminCalls,p));
}

function ReportRow({issue,app}){
  const [editing,setEditing]=useState(false),[resolution,setResolution]=useState(''),[busy,setBusy]=useState(false);
  const reporter=app.db.members.find(m=>m.id===issue.by)?.name||'Member';
  const status=issue.resolved?'Resolved':issue.ack?'Acknowledged':app.solo?'Open':'Awaiting lead';
  const date=new Date(issue.at).toLocaleString('en-GB',{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  async function update(action){
    if(busy)return;
    if(action==='resolve'&&!resolution.trim())return app.toast('Add a resolution first.');
    setBusy(true);
    try{
      const payload={id:issue.id};
      if(action==='resolve')payload.resolution=resolution.trim();
      if(action==='removeReportPhoto')payload.confirmed=true;
      if(await app.send(action,payload))setEditing(false);
    }finally{setBusy(false);}
  }
  return h(Card,{tone:issue.urgent&&!issue.resolved?'warn':issue.resolved?'green':undefined},
    h(Label,null,(issue.urgent?'Urgent':'Routine')+' · '+status),
    h(Heading,null,issue.kind),h(Hint,null,reporter+' · '+date),
    h(Txt,null,issue.text),
    !!issue.photo&&h(Photo,{photo:issue.photo}),
    !!issue.photoRemovedAt&&h(Hint,null,'Photo removed by the lead.'),
    isLead(app)&&!!issue.resolved&&!!issue.photo&&h(Stack,null,
      editing&&h(Hint,null,app.solo?'This permanently removes the photo from your notebook. The written report stays.':'This permanently removes the photo from the report for everyone when synced. The written report stays.'),
      editing&&h(Button,{label:'Confirm photo removal',disabled:busy,onPress:()=>update('removeReportPhoto')}),
      h(Button,{tone:'secondary',label:editing?'Keep photo':'Remove report photo',disabled:busy,onPress:()=>setEditing(!editing)})),
    !!issue.ack&&h(Hint,null,'Handled by '+issue.owner),
    !!issue.resolution&&h(Txt,null,issue.resolution),
    isLead(app)&&!issue.resolved&&h(Stack,null,
      !issue.ack&&!editing&&h(Button,{label:'Acknowledge',disabled:busy,onPress:()=>update('claim')}),
      editing&&h(Stack,null,
        h(Field,{label:'How was this resolved?',value:resolution,onChangeText:setResolution,multiline:true,maxLength:500}),
        !app.solo&&h(Hint,null,'The reporter can read this. Leave out private contact details.'),
        h(Button,{label:'Confirm resolution',disabled:busy,onPress:()=>update('resolve')})),
      h(Button,{tone:'secondary',label:editing?'Cancel':'Resolve issue',disabled:busy,onPress:()=>setEditing(!editing)})));
}
function Inbox(p){
  const [closed,select]=useState(false),[limit,show]=useState(8);
  const lead=isLead(p);
  const issues=p.db.issues.filter(i=>lead||i.by===p.me.id);
  const open=issues.filter(i=>!i.resolved);
  const visible=closed?issues.filter(i=>!!i.resolved):open.slice().sort((a,b)=>Number(b.urgent)-Number(a.urgent));
  return h(Stack,{gap:14},
    h(Title,null,p.solo?'Issue log':lead?'Lead inbox':'My reports'),
    h(Hint,null,p.solo?'These reports stay on this phone. Urgent issues appear first.':lead?'Urgent issues appear first. Acknowledge a report so the feeder knows you have seen it.':'If urgent, call the duty lead now. Check for acknowledgement here.'),
    h(Row,null,
      h(Chip,{label:'Open · '+open.length,selected:!closed,onPress:()=>{select(false);show(8);}}),
      h(Chip,{label:'Resolved · '+(issues.length-open.length),selected:closed,onPress:()=>{select(true);show(8);}})),
    h(Row,null,
      h(Button,{label:'Contacts',tone:'secondary',icon:'call-outline',onPress:()=>p.go('Contacts')}),
      h(Button,{label:'New report',tone:'secondary',icon:'add-outline',onPress:()=>p.go('Report')})),
    !visible.length&&h(Card,{tone:'green'},h(Txt,null,closed?'No resolved issues.':'No open issues.')),
    visible.slice(0,limit).map(issue=>h(ReportRow,{key:issue.id,issue,app:p})),
    visible.length>limit&&h(Button,{tone:'secondary',label:'Show more',onPress:()=>show(limit+8)}));
}
function directory(db){
  const p=db.settings,d=db.privateContacts||{};
  const entry=c=>({name:c?.name||'',tel:c?.tel||'',email:c?.email||''});
  return {lead:p.lead||'',tel:p.tel||'',backup:p.backup||'',backupTel:p.backupTel||'',location:p.location||'',
    admins:(p.admins||[]).map(({name,tel})=>({name,tel})),
    privateContacts:{vet:entry(d.vet),landlord:entry(d.landlord),outOfHours:d.outOfHours||''}};
}
function Edit({app,close}){
  const [initial]=useState(()=>directory(app.db));
  const [form,set]=useState(initial),[personal,tab]=useState(false),[busy,working]=useState(false);
  if(!isLead(app))return null;
  const priv=form.privateContacts;
  const stale=JSON.stringify(initial)!==JSON.stringify(directory(app.db));
  const text=(label,value,onChangeText,extra={})=>h(Field,{label,value,onChangeText,maxLength:40,...extra});
  const number=(label,value,onChangeText)=>text(label,value,onChangeText,{keyboardType:'phone-pad',maxLength:25,autoCorrect:false});
  const field=key=>value=>set(f=>({...f,[key]:value}));
  const admin=(index,key)=>value=>set(f=>({...f,admins:f.admins.map((row,i)=>i===index?{...row,[key]:value}:row)}));
  const external=(role,key)=>value=>set(f=>({...f,privateContacts:{...f.privateContacts,[role]:{...f.privateContacts[role],[key]:value}}}));
  async function save(){
    if(stale||busy)return;
    working(true);
    try{
      const payload={...form,admins:form.admins.filter(c=>c.name.trim()||c.tel.trim())};
      if(await app.send('lead',payload))close();
    }finally{working(false);}
  }
  return h(Stack,{gap:14},
    h(Title,null,'Edit contacts'),
    h(Row,null,
      h(Chip,{label:'Admins',selected:!personal,onPress:()=>tab(false)}),
      h(Chip,{label:'Vet & landlord',selected:personal,onPress:()=>tab(true)})),
    personal?h(Stack,null,
      h(Hint,null,app.solo?'Anyone who can open this local app can read these details.':'Only signed-in leads receive these details.'),
      ['vet','landlord'].map(role=>h(Card,{key:role},
        h(Heading,null,role==='vet'?'Vet':'Landlord'),
        text(role==='vet'?'Practice name':'Landlord name',priv[role].name,external(role,'name'),{maxLength:64}),
        number('Phone',priv[role].tel,external(role,'tel')),
        role==='vet'&&number('Out-of-hours phone',priv.outOfHours,v=>set(f=>({...f,privateContacts:{...f.privateContacts,outOfHours:v}}))),
        text('Email',priv[role].email,external(role,'email'),{autoCapitalize:'none',autoCorrect:false,keyboardType:'email-address',maxLength:128}))))
    :h(Stack,null,
      h(Hint,null,app.solo?'Save contact numbers for your own use on this phone.':'Feeders can see these numbers. Adding a phone contact does not give anyone app access.'),
      h(Card,null,
        text('Duty lead',form.lead,field('lead'),{maxLength:24}),
        number('Duty phone',form.tel,field('tel')),
        text('Backup admin',form.backup,field('backup')),
        number('Backup phone',form.backupTel,field('backupTel')),
        text('Field location and access',form.location,field('location'),{multiline:true,maxLength:500})),
      form.admins.map((c,i)=>h(Card,{key:i},
        text('Admin name',c.name,admin(i,'name')),
        number('Admin phone',c.tel,admin(i,'tel')),
        h(Button,{label:'Remove admin',tone:'ghost',onPress:()=>field('admins')(form.admins.filter((_,j)=>i!==j))}))),
      form.admins.length<20&&h(Button,{label:'Add admin',tone:'secondary',icon:'add-outline',onPress:()=>field('admins')([...form.admins,{name:'',tel:''}])})),
    stale&&h(Txt,{style:{color:colors.red}},'These contacts changed on another device. Cancel and reopen to view the latest details.'),
    h(Button,{label:'Save contacts',onPress:save,disabled:stale||busy}),
    h(Button,{label:'Cancel',tone:'ghost',onPress:close,disabled:busy}));
}
function PrivateContacts({app}){
  if(!isLead(app))return null;
  const {vet,landlord,outOfHours}=directory(app.db).privateContacts;
  const number=app.db.officialPhone;
  if(app.practice)return h(Card,null,h(Label,null,'Lead contacts · practice'),h(Txt,null,'Vet · '+(vet.name||'Unassigned')),h(Txt,null,'Landlord · '+(landlord.name||'Unassigned')),h(Hint,null,'Calling and external contact details are disabled in practice.'));
  return h(Stack,null,
    h(Label,null,app.solo?'Farm contacts on this phone':'Lead access only'),
    [['Vet',vet],['Landlord',landlord]].map(([title,c])=>h(Card,{key:title},
      h(Heading,null,title),
      h(Txt,null,c.name||'Name not saved'),
      phoneAction({name:title,tel:c.tel},app.toast,'call'),
      title==='Vet'&&phoneAction({name:'Out-of-hours vet',tel:outOfHours},app.toast,'night'),
      !!c.email&&h(Txt,{selectable:true},c.email))),
    h(Card,{tone:'warn'},
      h(Heading,null,'APHA · England'),
      h(Txt,null,'You handle routine APHA enquiries. You can authorise someone to speak for the farm.'),
      h(Txt,null,typeof number==='string'&&/^[\d ]+$/.test(number)?number+' · 24 hours':'Reconnect for the reporting number.'),
      h(Txt,null,'Report suspected notifiable disease immediately by phone. The app sends no reports outside your group.'),
      h(Button,{label:'Official guidance',tone:'secondary',icon:'open-outline',onPress:()=>openURL(sources[1][1],app.toast)})));
}
function Contacts(p){
  const [editing,edit]=useState(false);
  const lead=isLead(p);
  if(editing&&lead)return h(Edit,{app:p,close:()=>edit(false)});
  return h(Stack,{gap:14},
    h(Title,null,'Contacts'),
    p.params?.urgent&&h(Txt,null,p.solo?'No one was alerted. Follow the emergency plan now.':'Call now. Do not wait for an in-app acknowledgement.'),
    h(AdminCalls,{...p,urgent:!!p.params?.urgent}),
    lead&&h(Button,{label:'Edit contacts',onPress:()=>edit(true),icon:'create-outline'}),
    h(Row,null,
      h(Button,{label:p.solo?'Issue log':lead?'Lead inbox':'My reports',tone:'secondary',onPress:()=>p.go('Inbox')}),
      h(Button,{label:p.solo?'Log issue':'Raise issue',tone:'secondary',onPress:()=>p.go('Report')})),
    lead?h(PrivateContacts,{app:p}):h(Txt,null,routineEnquiries));
}
module.exports={Care,Report,Inbox,Contacts};

},
"Practice":function(module,exports,require){
'use strict';
// The practice farm lives only in memory. It has no host, login, vault,
// notification service or reference to the user's farm.
const farm=require("core/operations");
const {getVisit,addDay}=require("core/data");
const {preview,types}=require("core/herd");
const lead={id:'m0',role:'lead'};
const feeder={id:'maaaaaaaaaaaa',role:'feeder'};
const cover={id:'mbbbbbbbbbbbb',role:'feeder'};
const roles=[lead,feeder,cover];
const names=[['Hazel','Bramble','Pip','Conker','Clover','Fern','Poppy'],['Apple','Bertie','Mabel','Spot','Ivy']];
function example(){
 const db=farm.initial(), today=farm.farmDate();
 const edit=(action,payload)=>farm.change(db,lead,action,payload);
 edit('prepareHerd',{lead:'Robin',note:'Sample plan only. Check both drinkers and close the top gate.'});
 for(const [index,pigs] of names.entries()){
   const id='g'+(index?'b':'a').repeat(12);
   edit('growGroup',{id,name:index?'Orchard':'Top paddock',breed:types[index],stage:'Grower',count:pigs.length,born:addDay(today,-125),target:92});
   for(const [j,name] of pigs.entries()){
     for(let n=0;n<4;n++){
       edit('growMeasure',{id,pig:'p'+(j+1),name,day:addDay(today,-23+n*7),girth:75+3*n+j+index,length:83+3*n+j+index});
     }
   }
   edit('growFeed',{id,feed:{method:'fixed',product:'Example grower pellets',rate:index?1.6:1.5,bag:20}});
 }
 edit('growApply',{confirmed:true,plan:preview(db.groups,today)});
 const days=Array.from({length:7},(_,i)=>(i+1)+'/am');
 edit('member',{id:feeder.id,name:'Sam',days});
 edit('member',{id:cover.id,name:'Alex',days});
 db.privateContacts={vet:{name:'Example farm practice'},landlord:{name:'Example landlord'}};
 for(let i=-7;i<28;i++){
   const day=addDay(today,i),key=day+'/am';
   db.rota[key]=roles[(i+10)%3].id;
   if(i<0){
     const visit=getVisit(db,key);
     db.visits[key]={...visit,ticks:[true,true,true,true],actual:visit.plan.kg,done:day+'T09:15:00.000Z',note:i===-1?'Fresh straw in both shelters.':''};
   }
 }
 return {db,role:0,revision:0};
}
function view(state){
 const me=roles[state.role];
 return {me,local:true,practice:true,db:JSON.parse(JSON.stringify(farm.safeView(state.db,me))),queue:[],review:[],rev:state.revision};
}
function change(state,action,payload){
 const db=JSON.parse(JSON.stringify(state.db));
 farm.change(db,roles[state.role],action,payload);
 return {...state,db,revision:state.revision+1};
}
module.exports={example,view,change,roles};

},
"Journal":function(module,exports,require){
'use strict';
const farm=require("core/operations");
const {serviceRoot}=require("farm-url");
const clone=value=>JSON.parse(JSON.stringify(value));
function solo(){
 return {me:{id:'m0',role:'lead'},rev:0,local:true,db:{...farm.initial(),officialPhone:'03000 200 301'},queue:[],review:[]};
}
function adopt(s,view){
 if(!view?.me?.id||!view.db?.members||!Number.isSafeInteger(view.rev)||s.me&&s.me.id!==view.me.id)
   throw Error('The account changed. Sign in again.');
 return {...s,me:view.me,db:clone(view.db),rev:view.rev};
}
function signInRequest(code,host,prior){
 if(!prior?.queue?.length&&!prior?.review?.length)return {code};
 if(!prior.me?.id||prior.host!==host)throw Error('This phone has pending changes for the original farm. Reconnect it before signing in.');
 return {code,expectedMemberId:prior.me.id};
}
function connect(view,host,prior){
 if(!view.token||!view.expires)throw Error('Sign in again.');
 const same=prior?.me?.id===view.me?.id&&prior.host===host;
 if(!same&&(prior?.queue.length||prior?.review.length))throw Error('Use a code for the original member to restore pending changes.');
 return replay(adopt({token:view.token,expires:view.expires,host,local:false,locked:false,
  queue:same?prior.queue:[],review:same?prior.review:[]},view),Boolean(same && prior.queue.length && prior.rev!==view.rev));
}
function post(s,action,payload,id){
 if(s.locked)throw Error('Sign in to unlock the records.');
 const next=clone(s);
 farm.change(next.db,next.me,action,clone(payload));
 if(next.local)next.rev++;
 else next.queue.push({id,action,payload:clone(payload),rev:next.rev+next.queue.length});
 return next;
}
// Called only against the canonical remote db. Never silently recompute the
// user's consent after a plan or an assignment has changed on another phone.
function replay(s,conflict){
 const out={...s,queue:[],review:s.review.slice()};
 for(const item of s.queue){
   if(conflict && item.action!=='report'){
     out.review.push({...item,reason:'The shared record changed. Check before re-entering.'}); continue;
   }
   const db=clone(out.db);
   try{
     farm.change(db,out.me,item.action,item.payload);
     out.db=db;
     out.queue.push({...item,rev:out.rev+out.queue.length});
   }catch(e){out.review.push({...item,reason:e.message});conflict=true}
 }
 return out;
}
async function request(host,path,body,s){
 let root;
 try{root=serviceRoot(host)}catch{throw Error('The shared farm service has not been connected.')}
 const abort=new AbortController();
 const timeout=setTimeout(()=>abort.abort(),12000);
 try{
   const res=await fetch(root+'/api/'+path,{
     signal:abort.signal,method:body===undefined?'GET':'POST',credentials:'omit',redirect:'error',
     headers:{'Accept':'application/json','Content-Type':'application/json',...(s?{'Authorization':'Bearer '+s.token,'X-Clay-Member':s.me.id}:{})},
     ...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(res.status===204)return null;
   if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Cannot reach the shared farm service.');
   const data=await res.json();
   if(!res.ok)throw Object.assign(Error(data.error||'Try again later.'),{status:res.status,data});
   return data;
 }finally{clearTimeout(timeout)}
}
async function flush(s,save,http=request){
 if(s.local||s.locked)return s;
 try{
   while(s.queue.length){
     const [item,...rest]=s.queue;
     let view,failure;
     try{view=await http(s.host,'change',item,s)}
     catch(err){
       if(![400,403,409,413,422].includes(err.status))throw err;
       if(err.status===409&&err.data?.db){view=err.data}
       else view=await http(s.host,'state',undefined,s);
       failure=err.message;
     }
     s=replay({...adopt(s,view),queue:rest,review:failure?[...s.review,{...item,reason:failure}]:s.review},Boolean(failure)||view.rev!==item.rev+1);
     await save(s);
   }
   const latest=await http(s.host,'state?since='+s.rev,undefined,s);
   if(latest){s=adopt(s,latest);await save(s)}
   if(s.expires && s.expires-Date.now()<=7*86400000){
     const active=await http(s.host,'renew',{},s);
     if(Number.isSafeInteger(active?.expires)&&active.expires>s.expires){
       s={...s,expires:active.expires};await save(s);
     }
   }
   return s;
 }catch(err){
   if(err.status===401)await save({...s,locked:true,token:null,db:null});
   throw err;
 }
}
async function cover(s,payload,id,http=request){
 if(s.local)return post(s,'cover',payload,id);
 if(s.queue.length||s.locked)throw Error('Sync the waiting changes before taking cover.');
 const item=post(s,'cover',payload,id).queue[0];
 return adopt(s,await http(s.host,'change',item,s));
}
module.exports={post,signInRequest,connect,flush,request,cover,solo};

},
"core/data":function(module,exports,require){
// All dates use the device's local calendar. Record IDs include the date and duty.
const sources = {
  RBST:['Rare Breeds Survival Trust','https://www.rbst.org.uk/watchlist-breed/oxford-sandy-and-black/'],
  BPA:['British Pig Association','https://www.britishpigs.org.uk/breed-information/gloucestershire-old-spots'],
  MSD:['MSD Veterinary Manual','https://www.msdvetmanual.com/behavior/behavior-of-production-animals/behavior-of-swine'],
  RSPCA:['RSPCA','https://www.rspca.org.uk/adviceandwelfare/farm/pigs'],
  mirror:['Broom, Sena & Moynihan, Animal Behaviour (2009)','https://doi.org/10.1016/j.anbehav.2009.07.027']
};
const facts = [
 ['The Oxford Sandy and Black is nicknamed the “Plum Pudding Pig” because of its dark patches.', 'RBST'],
 ['In one study, seven out of eight pigs used a mirror to find a hidden bowl of food.', 'mirror'],
 ['Gloucestershire Old Spots used to forage for fallen apples. That earned them the name “Orchard Pig”.', 'BPA'],
 ['Piglets sometimes start a game of chase with a toss of the head and a quick spin.', 'MSD'],
 ['A sow can call her piglets over for milk with a series of grunts.', 'MSD'],
 ['Pigs can get the zoomies, running, twisting and jumping as they play.', 'RSPCA'],
 ['There’s a word for letting pigs forage for acorns in woodland. It’s called pannage.', 'RBST'],
 ['Researchers have identified more than 20 different sounds that pigs make.', 'MSD'],
 ['Some pigs have learnt to use a joystick to play a video game.', 'RSPCA'],
 ['Before giving birth, a sow will build a nest for her piglets if she has the chance.', 'MSD'],
 ['Pigs can bark as well as grunt. A bark can be an alarm call or part of a game.', 'MSD'],
 ['The Oxford Sandy and Black is also known as the Oxford Forest Pig, after its woodland origins.', 'RBST']
];
const periods=['am','pm'];
const times={am:'Morning',pm:'Evening'};
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const slots=weekdays.flatMap((_,i)=>periods.map(p=>(i+1)+'/'+p));
function dayKey(date=new Date()){
 return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
function addDay(key,offset){
 const dt=new Date(key+'T12:00:00');dt.setDate(dt.getDate()+offset);return dayKey(dt);
}
function week(start){return Array.from({length:7},(_,i)=>addDay(start,i))}
function weeklyKey(key){return (new Date(key.slice(0,10)+'T12:00:00').getDay()||7)+'/'+key.slice(-2)}
function planAt(db,key){
 const oneOff=db.settings.once?.day===key.slice(0,10)&&key.endsWith('/am');
 const p=oneOff?db.settings.once:db.settings;
 return {type:p.type,kg:p[key.slice(-2)],count:p.count,...(oneOff?{once:true}:{}),...(p.feeds?.length?{feeds:p.feeds.map(l=>({...l}))}:{})};
}
function visiblePeriods(db,date){
 return db.settings.twice ? periods : ['am'];
}
function planWeek(db,start,reroll=false){
 return planDays(db,week(start),reroll);
}
function planDays(db,days,reroll=false){
 const start=days[0],fixed={},prior={};
 for(const day of days){
  for(const p of periods){
   const k=day+'/'+p;
   if(!visiblePeriods(db,day).includes(p)) fixed[k]='';
   else if(db.visits[k] || db.pins[k] || (!reroll && Object.hasOwn(db.rota,k))) fixed[k]=db.visits[k]?.scheduled ?? db.visits[k]?.member ?? db.rota[k] ?? '';
  }
 }
 for (const [key,id] of Object.entries(db.rota)){
  const day=key.slice(0,10);
  if(id && day<start && day>=addDay(start,-28))prior[id]=(prior[id]||0)+1;
 }
 const result=(typeof module!=='undefined'&&module.exports?require("core/rota").allocateRota:allocateRota)(days,db.members,fixed,prior);
 if(!db.settings.twice) for(const day of days) delete result[day+'/pm'];
 return result;
}
function getVisit(db,key){
 return db.visits[key] || {member:db.rota[key]||'',plan:planAt(db,key),ticks:[false,false,false,false],note:'',done:null};
}
function checkItem(db,key,index){
 if(!db.settings.twice && key.endsWith('/pm'))return false;
 const v=getVisit(db,key);
 if(v.done||!v.member||!Number.isInteger(index)||index<0||index>3) return false;
 v.ticks[index]=!v.ticks[index]; db.visits[key]=v;
 if(!v.coverAt&&!v.ticks.some(Boolean)&&!v.note&&!Object.keys(faultsFor(db,key)).length) delete db.visits[key];
 return true;
}
function faultsFor(db,key){
 const visit=db.visits[key];
 if(visit?.done)return visit.exceptions || {};
 if(!visit?.member)return {};
 const ids={};
 for(const issue of db.issues){
  if(issue.visit!==key||issue.resolved||issue.by!==visit.member)continue;
  const idx={'Water supply':1,'Missing pig':2,'Electric fence':3}[issue.kind];
  if(idx && !visit.ticks[idx] && !ids[idx])ids[idx]=issue.id;
 }
 return ids;
}
function finishVisit(db,key,amount,note,acceptProblems=false){
 if(!db.settings.twice && key.endsWith('/pm'))return false;
 const v=db.visits[key],issues=faultsFor(db,key);
 if(!v || !v.member || v.done || v.ticks.length!==4 || !v.ticks.every((ok,i)=>ok||(acceptProblems&&issues[i])) || !Number.isFinite(amount) || amount<=0 || amount>9999)return false;
 Object.assign(v,{actual:amount,note,done:new Date().toISOString(),exceptions:issues});return true;
}
function updateSettings(db,next,from=''){ 
 if(db.settings.twice && !next.twice) {
  for(const k of Object.keys(db.rota)) if(k>=from && k.endsWith('/pm')&&!db.visits[k]){delete db.rota[k];delete db.pins[k]}
 }
 db.settings=next;
}
if(typeof module!=='undefined'&&module.exports)module.exports={planWeek,addDay,week,weeklyKey,visiblePeriods,checkItem,finishVisit,faultsFor,getVisit,updateSettings,slots,facts,sources};

},
"core/herd":function(module,exports,require){
'use strict';
// Shared validation and calculation for the lead dashboard and the server.
const herd=(()=>{
 const guide='https://www.marriages.co.uk/downloads/Marriages-Winter-Pig-Feeding-Guide.pdf#page=2';
 const metres=typeof module!=='undefined'&&module.exports?require("core/tape"):tape;
 const types=['Oxford Sandy & Black','Gloucestershire Old Spots','Other traditional breed','Commercial or crossbred','Other'];
 const stages=['Grower','Finisher','Weaner','Other'];
 const methods={curve:'Feed label · weight chart',percent:'Feed label · % of liveweight',fixed:'Agreed kg per pig per day',age:'Traditional breeds · age guide'};
 const check=(ok,msg)=>{if(!ok)throw Object.assign(new Error(msg),{status:400})};
 const number=(n,max=9999,min=0)=>Number.isFinite(n)&&n>=min&&n<=max;
 const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
 const plus=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
 const round=(n,p=2)=>Math.round((n+1e-10)*10**p)/10**p;
 const last=g=>g.measurements.at(-1);
 const text=(v,n,needed=false)=>{check(typeof v==='string'&&v.length<=n&&(!needed||v.trim()),'Check the highlighted details and length.');return v.trim()};
 function stats(g,today){
  const now=last(g),prev=g.measurements.at(-2);
  const interval=prev?days(prev.day,now.day):0, daily=interval?(now.kg-prev.kg)/interval:null;
  const gap=g.target&&now?Math.max(g.target-now.kg,0):null;
  const remaining=daily>0&&gap>0?Math.ceil(gap/daily):0;
  return {now,prev,interval,rate:daily===null?null:Math.round(daily*1000),
   total:now?round(now.kg*g.count,1):null,age:g.born?Math.floor(days(g.born,today)/7):null,
   targetDate:remaining>0&&remaining<=3650?plus(now.day,remaining):null,
   gap:gap===null?null:round(gap,1)};
 }
 function normalize(g,feed){
  const f=feed||{};
  check(Object.hasOwn(methods,f.method),'Choose the basis for this feed.');
  const value={method:f.method,product:text(f.product||'',48,true),bag:f.bag??0,price:f.price??0};
  check(number(value.bag,2000)&&number(value.price,100000)&&(!value.price||value.bag),'Enter the bag size to calculate cost.');
  if(f.method==='age'){
   check(types.slice(0,3).includes(g.breed)&&['Grower','Finisher'].includes(g.stage),'The age guide is for growing traditional breeds only.');
   check(g.born&&f.weaned===true,'Enter a birth date and confirm weaning between 8 and 12 weeks.');
   value.weaned=true;
  }else if(f.method==='curve'){
   check(number(f.low,999,0.1)&&number(f.high,999,0.1)&&f.high>f.low,'Choose two increasing liveweights from the same feed chart.');
   check(number(f.from,99,0.001)&&number(f.to,99,0.001),'Enter both daily allowances from the chart.');
   Object.assign(value,{low:f.low,high:f.high,from:f.from,to:f.to});
  }else{
   check(number(f.rate,f.method==='percent'?100:99,0.001),'Enter a positive feed rate from your approved plan.');
   value.rate=f.rate;
  }
  const parts=typeof module!=='undefined'&&module.exports?require("core/rations"):pigRations;
  return Object.assign(value,parts.readExtras(g,f,value));
 }
 function ration(g,today,feed=g.feed){
  check(feed,'Add feed details for this group.');
  const f=normalize(g,feed),s=stats(g,today);let per,explain;
  const needsWeight=['curve','percent'].includes(f.method);
  if(needsWeight)check(s.now,'Record this group’s weight first.');
  if(f.method==='curve'){
   const x=s.now.kg;
   check(x>=f.low&&x<=f.high,'The latest weight falls outside this chart. Update the two reference rows.');
   per=f.from+(x-f.low)*(f.to-f.from)/(f.high-f.low);
   explain='At '+x+' kg, between the '+f.low+' and '+f.high+' kg rows.';
  }else if(f.method==='percent'){
   per=s.now.kg*f.rate/100;
   explain=f.rate+'% of '+s.now.kg+' kg liveweight.';
  }else if(f.method==='age'){
   check(s.age>=8,'This guide starts at eight weeks of age for weaned pigs.');
   const pounds=Math.min(5,Math.floor(s.age/4));per=pounds*0.45359237;
   explain=s.age+' weeks · '+pounds+' lb per pig daily, capped at 5 lb.';
  }else{
   per=f.rate;explain='Agreed daily allowance per pig.';
  }
  const kg=round(per*g.count,f.method==='fixed'?3:2);
  check(kg>=0.01&&kg<=9999,'Check the daily amount and pig count.');
  const parts=typeof module!=='undefined'&&module.exports?require("core/rations"):pigRations;
  return parts.mix(g,f,kg,per,explain,round);
 }
 function preview(groups,today){
  const active=groups.filter(g=>!g.archived);check(active.length,'Add a group first.');
  const lines=active.map(g=>{
   try{return ration(g,today)}catch(e){check(false,g.name+' — '+e.message)}
  });
  const count=lines.reduce((a,l)=>a+l.count,0),kg=round(lines.reduce((a,l)=>a+l.kg,0),3);
  check(count<=999&&kg<=9999,'Check the total head count or feed amount.');
  const parts=typeof module!=='undefined'&&module.exports?require("core/rations"):pigRations;
  const products=new Set(lines.map(l=>l.product));
  const type=lines.some(l=>l.items.length)?'Feed & supplements':products.size===1?lines[0].product:'Separate group feeds';
  return {count,kg,type,lines:lines.map(parts.forFeeder)};
 }
 function edit(db,me,action,p,today){
  if(me.id!=='m0'||me.role!=='lead')throw Object.assign(new Error('Only the duty lead can change growth and feeding data.'),{status:403});
  check(db.settings.ready||db.settings.planning===true,'Set up your group first.');
  const groups=db.groups||[],g=groups.find(x=>x.id===p.id);
  if(action==='growCancelDay'){
   check(p.confirmed===true&&p.day===today&&db.settings.once?.day===today&&!db.visits[today+'/am'],'Today’s plan cannot be cancelled.');
   delete db.settings.once;return;
  }
  if(action==='growApply'){
   const proposed=preview(groups,today);
   check(p.confirmed===true&&JSON.stringify(p.plan)===JSON.stringify(proposed),'Review the current figures and confirm your feed plan.');
   if(p.onlyDay!==undefined){
    check(db.settings.ready&&db.settings.count===proposed.count,'First approve a regular plan for this pig count.');
    check(p.onlyDay===today&&!db.visits[today+'/am']&&!db.visits[today+'/pm'],'The feed has started or the day changed. Review the plan again.');
    db.settings.once={day:today,count:proposed.count,am:proposed.kg,type:proposed.type,feeds:proposed.lines};
    return;
   }
   delete db.settings.once;
   db.settings.count=proposed.count;db.settings.type=proposed.type;db.settings.am=proposed.kg;
   db.settings.feeds=proposed.lines;db.settings.ready=true;delete db.settings.planning;return;
  }
  if(action==='growGroup'){
   check(typeof p.id==='string'&&/^g[a-f0-9]{12,40}$/.test(p.id)&&(!g?groups.length<100:!g.archived),'Check the group reference.');
   const name=text(p.name,36,true);
   check(!groups.some(o=>o.id!==p.id&&!o.archived&&o.name.toLowerCase()===name.toLowerCase()),'Use a different group name.');
   check(types.includes(p.breed)&&stages.includes(p.stage),'Choose a breed and stage.');
   check(Number.isInteger(p.count)&&number(p.count,999,1)&&number(p.target,999),'Check the pig count and target weight.');
   check(!p.born||(valid(p.born)&&p.born<=today&&p.born>='1900-01-01'&&(!g?.measurements.length||p.born<=g.measurements[0].day)),'Check the birth date against the weigh-ins.');
   const pigs=metres.resize(g||{count:0},p.count,p.leaving);
   const fields={pigs,name,breed:p.breed,stage:p.stage,count:p.count,born:p.born||'',target:p.target};
   if(g){
    if(g.breed!==p.breed||g.stage!==p.stage||g.born!==fields.born)g.feed=null;
    Object.assign(g,fields);
   }else{
    groups.push({id:p.id,...fields,measurements:[],feed:null});db.groups=groups;
   }return;
  }
  if(action==='growRestore'){
   check(g?.archived&&!groups.some(x=>!x.archived&&x.name.toLowerCase()===g.name.toLowerCase()),'Check that no active group uses that name.');
   g.archived=false;return;
  }
  check(g&&!g.archived,'Choose an active group.');
  if(action==='growArchive'){check(p.confirmed===true,'Confirm you want to archive this group.');g.archived=true;return}
  if(action==='growFeed'){
   const value=normalize(g,p.feed);ration(g,today,value);g.feed=value;return;
  }
  if(['growRename','growMeasure','growDeleteReading'].includes(action)){metres.edit(g,action,p,today);return}
  if(action==='growWeight'){
   check(!g.measurements.some(m=>m.readings&&m.day===p.original),'Edit the individual measurements for this date.');
   check(valid(p.day)&&p.day<=today&&p.day>=(g.born||'1900-01-01'),'Choose a valid weigh-in date on or after birth.');
   check(number(p.kg,999,0.1)&&Number.isInteger(p.sample)&&number(p.sample,g.count,1),'Enter a positive mean liveweight and how many pigs you weighed.');
   const rows=g.measurements;
   check(p.original?rows.some(m=>m.day===p.original):rows.length<2000,'Reopen this weigh-in.');
   check(!rows.some(m=>m.day===p.day&&m.day!==p.original),'A weight exists on that date. Edit it in the history.');
   g.measurements=rows.filter(m=>m.day!==p.original).concat({day:p.day,kg:round(p.kg),sample:p.sample,note:text(p.note||'',200)}).sort((a,b)=>a.day.localeCompare(b.day));return;
  }
  if(action==='growRemove'){
   check(p.confirmed===true&&g.measurements.some(m=>!m.readings&&m.day===p.day),'Confirm the weigh-in to remove.');
   g.measurements=g.measurements.filter(m=>m.day!==p.day);return;
  }
  check(false,'Unknown growth action.');
 }
 return {types,stages,methods,stats,guide,preview,ration,edit,round,last,days};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=herd;
},
"core/operations":function(module,exports,require){
'use strict';
// Operations run identically in the offline outbox and on the authoritative server.
// Browser role checks are only for usability. The server derives me from its session.
const farm = (function(core, calendar){
 const {week,planWeek,addDay,getVisit,faultsFor,checkItem,finishVisit}=core;
 const {isAvailable}=calendar;
 const kinds=['Electric fence','Water supply','Pig health','Missing pig','Gate or shelter','Feed','Other'];
 function farmDate(){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
 }
 function must(ok,message,status=400){if(!ok)throw Object.assign(new Error(message),{status})}
 function string(v,max=500,required=false){
  must(typeof v==='string'&&v.length<=max&&(!required||v.trim()),'Check the length and complete the required fields.');
  return v.trim();
 }
 function validDate(x){
  return typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 }
 const amount=n=>Number.isFinite(n)&&n>=0.01&&n<=9999&&Math.abs(1000*n-Math.round(1000*n))<0.000001;
 function phoneKey(v){return (v||'').replace(/\D/g,'').replace(/^(?:0044|44)?0?/,'')}
 function phone(v){
  v=string(v||'',25);
  const digits=v.replace(/\D/g,'');
  must(!v||(/^\+?[ 0-9()-]+$/.test(v)&&digits.length>=7&&digits.length<=15),'Check the phone number.');
  must(!/^3000(?:200(301)|600(704))$/.test(phoneKey(v))&&!/^3003(038)268$/.test(phoneKey(v)),'Use the contact’s own number.');
  return v;
 }
 function adminNumbers(p){
  const numbers=[p.tel,p.backupTel,...(p.admins||[]).map(c=>c.tel)].filter(Boolean).map(phoneKey);
  must(new Set(numbers).size===numbers.length,'Use a different phone number for each admin.');
  return numbers;
 }
 function externalDetails(c){
  must(c&&typeof c==='object'&&!Array.isArray(c),'Check the private contacts.');
  const name=string(c.name||'',64),tel=phone(c.tel),email=string(c.email||'',128);
  must(!email||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),'Check the email address.');
  return {name,tel,email};
 }
 function guardDirectory(s,directory){
  const shared=adminNumbers(s);
  for(const number of [directory?.vet?.tel,directory?.landlord?.tel,directory?.outOfHours]){
   must(!number||!shared.includes(phoneKey(number)),'A private contact number cannot also be an admin number.');
  }
 }
 function initial(){
  const db={version:1,visits:{},pins:{},issues:[],last:{},fact:-1};
  db.members=[{id:'m0',name:'Duty lead',availability:[],dateAvailability:{}}];
  db.rota={}; db.settings={lead:'Duty lead',tel:'',location:'',type:'',count:0,am:0,note:'',twice:false,facts:true,colourScheme:'oat',ready:false};
  return db;
 }
 function change(db,me,action,p){
  must(p&&typeof p==='object'&&!Array.isArray(p),'Invalid data.');
  const lead=me?.id==='m0'&&me.role==='lead';
  const now=new Date().toISOString(),today=farmDate(), member=id=>db.members.find(m=>m.id===id);
  must(member(me?.id),'Please sign in again.',403);
  function admin(){must(lead,'Only the duty lead can do that.',403)}
  function person(id){
   const m=member(id); must(m,'Feeder not found.');must(lead||me.id===id,'You can only change your availability.',403); return m;
  }
  function validDay(day){must(validDate(day)&&day>=today&&day<=addDay(today,730),'Choose a date within the next two years.')}
  function visit(){
   must(db.settings.ready,'The lead must confirm the feed plan first.');
   const key=p.key;
   must(typeof key==='string'&&validDate(key.slice(0,10))&&key===key.slice(0,10)+'/am'&&key.slice(0,10)<=today&&key.slice(0,10)>=addDay(today,-7),'Check the feeding date.');
   const v=getVisit(db,key);
   must(v.member&&v.member===p.member&&v.member===me.id,'Only the feeder doing this visit can record it.',403);
   must(!v.done,'This feed has already been logged.');
   must(v.plan.kg===p.kg&&v.plan.type===p.type&&v.plan.count===p.count&&JSON.stringify(v.plan.feeds||[])===JSON.stringify(p.feeds||[]),'The feed plan changed. Check the ration first.');
   return v;
  }
  function issue(){
   admin();const i=db.issues.find(v=>v.id===p.id);must(i&&!i.resolved,'This report is no longer open.');return i;
  }
  if(typeof action==='string'&&action.startsWith('grow')){
   admin();const model=typeof module!=='undefined'&&module.exports?require("core/herd"):herd;
   return model.edit(db,me,action,p,today);
  }
  switch(action){
   case 'prepareHerd':case 'setup':case 'settings':{
    admin();
    const planning=action==='prepareHerd';
    if(action==='settings')must(!db.settings.feeds?.length&&!db.settings.once,'Open Rations to review the complete plan.');
    must(action!=='settings'?!db.settings.ready:db.settings.ready,'Check setup status.');
    if(!planning)must(Number.isInteger(p.count)&&p.count>=1&&p.count<=999&&amount(p.am),'Enter a valid pig count and daily total.');
    const next=planning?{planning:true,note:string(p.note||'')}:{type:string(p.type,48,true),count:p.count,am:p.am,note:string(p.note||'')};
    if(action!=='settings'){
     const name=string(p.lead,24,true);
     Object.assign(next,{lead:name,tel:phone(p.tel),ready:!planning});
     guardDirectory({...db.settings,...next},db.privateContacts);
     if(!planning)delete db.settings.planning;
     db.members[0].name=name;
     db.members[0].availability=week(today).map((_,i)=>(i+1)+'/am');
     if(p.today===true)db.rota[today+'/am']='m0';else delete db.rota[today+'/am'];
    }
    if(db.settings.type!==next.type||db.settings.am!==next.am||db.settings.count!==next.count){delete db.settings.feeds;delete db.settings.once;}
    Object.assign(db.settings,next); break;
   }
   case 'instructions':{
    admin();db.settings.note=string(p.note);break;
   }
   case 'lead':{
    admin(); const name=string(p.lead,24,true);
    must(!db.members.some(m=>m.id!=='m0'&&m.name.toLowerCase()===name.toLowerCase()),'Another feeder uses that name.');
    const next={lead:name,tel:phone(p.tel),backupTel:phone(p.backupTel),backup:string(p.backup||'',40),location:string(p.location||'')};
    const list=p.admins===undefined?db.settings.admins||[]:p.admins;
    must(Array.isArray(list)&&list.length<=20,'Use up to 20 additional admins.');
    next.admins=list.map(c=>{
     must(c&&typeof c==='object'&&!Array.isArray(c),'Check the admin details.');
     const tel=phone(c.tel);
     must(tel,'Enter a phone number for each extra admin.');
     return {name:string(c.name,40,true),tel};
    });
    const source=p.privateContacts===undefined?db.privateContacts||{}:p.privateContacts;
    must(source&&typeof source==='object'&&!Array.isArray(source),'Check the private contacts.');
    const details={vet:externalDetails(source.vet||{}),landlord:externalDetails(source.landlord||{}),outOfHours:phone(source.outOfHours)};
    guardDirectory(next,details);
    Object.assign(db.settings,next);db.privateContacts=details;member('m0').name=name;break;
   }
   case 'member':{
    const m=member(p.id);
    if(!m){admin();must(/^m[a-f0-9]{12,40}$/.test(p.id)&&db.members.length<100,'Invalid or extra feeder.')}
    else person(p.id);
    const name=lead?string(p.name,24,true):m.name;
    must(!db.members.some(x=>x.id!==p.id&&x.name.toLowerCase()===name.toLowerCase()),'Use a different name for each feeder.');
    must(Array.isArray(p.days)&&p.days.length<=7&&p.days.every(d=>typeof d==='string'&&/^[1-7]\/am$/.test(d)),'Choose valid weekdays.');
    const fields={name,availability:Array.from(new Set(p.days))};
    if(m)Object.assign(m,fields);else db.members.push({id:p.id,...fields,dateAvailability:{}});
    if(p.id==='m0')db.settings.lead=name;
    break;
   }
   case 'availabilityDate':{
    const m=person(p.id); validDay(p.from);
    must(validDate(p.end)&&p.end>=p.from&&p.end<=addDay(p.from,365)&&['yes','off','usual'].includes(p.choice),'Choose a valid end date up to one year later.');
    for(let day=p.from;day<=p.end;day=addDay(day,1)){
     if(p.choice==='usual')delete m.dateAvailability[day];else m.dateAvailability[day]=p.choice==='yes'?['am']:[];
    }break;
   }
   case 'assign':{
    admin(); const day=string(p.key,13).slice(0,10);validDay(day);
    must(p.key===day+'/am'&&!db.visits[p.key],'This duty is locked.');
    must(p.member===''||member(p.member)&&isAvailable(member(p.member),p.key),'Choose an available feeder.');
    db.rota[p.key]=p.member;if(p.member)db.pins[p.key]=true;else delete db.pins[p.key];break;
   }
   case 'apply':{
    admin();validDay(p.start);
    const rota=planWeek(db,p.start,true);
    must(p.rota&&Object.keys(rota).every(k=>p.rota[k]===rota[k]),'Availability changed. Review the new rota first.');
    Object.assign(db.rota,rota);break;
   }
   case 'cover':{
    must(db.settings.ready,'The lead must confirm the feed plan first.');
    must(p.key===today+'/am','Only the current daily feed can be covered.');
    must(p.member===me.id,'You can only cover a feed as yourself.',403);
    must(p.confirmed===true,'Check that no one has fed the pigs and confirm the handover.');
    const v=getVisit(db,p.key);
    must(!v.done&&!v.ticks[0],'The pigs have already been fed. Do not feed them again.');
    must(!db.visits[p.key]&&!db.visits[today+'/pm'],'A visit has already started. Check with the duty lead.');
    must(v.member!==me.id&&p.scheduled===v.member,'The duty changed. Check who is feeding today.');
    must(v.plan.kg===p.kg&&v.plan.type===p.type&&v.plan.count===p.count&&JSON.stringify(v.plan.feeds||[])===JSON.stringify(p.feeds||[]),'The feed plan changed. Check the ration first.');
    db.visits[p.key]={...v,member:me.id,scheduled:v.member,coverAt:now};
    break;
   }
   case 'tick':{
    const v=visit();must(Number.isInteger(p.index)&&p.index>=0&&p.index<4&&typeof p.value==='boolean','Choose a check.');
    must(!faultsFor(db,p.key)[p.index],'This check is already flagged.');
    if(v.ticks[p.index]!==p.value)checkItem(db,p.key,p.index);break;
   }
   case 'note':{
    const v=visit();v.note=string(p.note);
    if(v.coverAt||v.note||v.ticks.some(Boolean)||Object.keys(faultsFor(db,p.key)).length)db.visits[p.key]=v;
    else delete db.visits[p.key];break;
   }
   case 'finish':{
    visit();
    must(amount(p.actual)&&finishVisit(db,p.key,p.actual,string(p.note),p.accept===true),'Complete the checks and confirm the amount actually fed.');break;
   }
   case 'report':{
    must(typeof p.id==='string'&&/^p[a-f0-9]{12,40}$/.test(p.id)&&!db.issues.some(i=>i.id===p.id),'Check the report reference.');
    must(kinds.includes(p.kind)&&typeof p.urgent==='boolean','Choose a problem type and priority.');
    const text=string(p.text,500,true),photo=p.photo||'';
    must(typeof photo==='string'&&(!photo||photo.length<=170000&&/^data:image\/jpeg;base64,\/9j\/[a-z0-9+/]+=*$/i.test(photo)),'Choose a smaller JPEG photo.');
    let visitKey='';
    const idx={'Water supply':1,'Missing pig':2,'Electric fence':3}[p.kind];
    if(idx&&typeof p.key==='string'&&validDate(p.key.slice(0,10))&&p.key===p.key.slice(0,10)+'/am'&&p.key<=today+'/am'&&db.settings.ready){
     const v=getVisit(db,p.key);
     if(!v.done&&v.member===me.id){v.ticks[idx]=false;db.visits[p.key]=v;visitKey=p.key}
    }
    db.issues.unshift({id:p.id,text,photo,urgent:p.urgent,at:now,by:me.id,kind:p.kind,owner:'',ack:null,resolved:null,visit:visitKey});
    break;
   }
   case 'removeReportPhoto':{
    admin();
    const i=db.issues.find(item=>item.id===p.id);
    must(i?.resolved&&i.photo,'Only a resolved report with a photo can be updated.');
    must(p.confirmed===true,'Confirm that the photo is no longer needed.');
    i.photo='';
    i.photoRemovedAt=now;
    break;
   }
   case 'claim':case 'resolve':{
    const i=issue();
    if(action==='resolve'){i.resolution=string(p.resolution,500,true);i.resolved=now}
    i.owner=db.settings.lead;i.ack=i.ack||now;break;
   }
   default:must(false,'Unknown change.');
  }
 }
 function safeView(db,me){
  if(me.id==='m0'&&me.role==='lead')return db;
  const {groups,privateContacts,officialPhone,...publicDb}=db;
  return {...publicDb,members:db.members.map(m=>m.id===me.id?m:{id:m.id,name:m.name,availability:[],dateAvailability:{}}),
    issues:db.issues.filter(i=>i.by===me.id)};
 }
 return {initial,change,safeView,kinds,farmDate};
})(typeof module!=='undefined'&&module.exports?require("core/data"):{fresh,week,planWeek,addDay,getVisit,faultsFor,checkItem,finishVisit},
   typeof module!=='undefined'&&module.exports?require("core/rota"):{isAvailable});
if(typeof module!=='undefined'&&module.exports)module.exports=farm;

},
"core/rota":function(module,exports,require){
// An individual date replaces both weekly periods. [] blocks the whole day.
// Removing the date key restores the weekly pattern (Mon=1, Sun=7).
function isAvailable(member, key) {
  const [day, period] = key.split('/');
  const override = member?.dateAvailability?.[day];
  if (Array.isArray(override)) return override.includes(period);
  // Interpret a local calendar label without a time zone conversion.
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay() || 7;
  return member?.availability?.includes(weekday + '/' + period) ?? false;
}

// Days are local YYYY-MM-DD labels.
// Counts in prior cover duties outside this window, excluding its locks.
function allocateRota(days, members, locked = {}, prior = {}) {
  const keys = [];
  const choices = [];
  const result = {};
  const nights = new Map();
  const load = new Map(members.map(({ id }) => [id, Number(prior[id]) || 0]));
  const movable = new Map(members.map(({ id }) => [id, new Set()]));
  const open = [];

  for (const day of days) {
    const date = new Date(day + 'T00:00:00Z');
    const n = keys.length;
    if (n && +date - Date.parse(days[n / 2 - 1] + 'T00:00:00Z') === 86400000) {
      nights.set(n, n - 1);
      nights.set(n - 1, n);
    }
    for (const period of ['am', 'pm']) {
      const i = keys.length;
      const key = day + '/' + period;
      keys.push(key);
      if (Object.prototype.hasOwnProperty.call(locked, key)) {
        const id = locked[key];
        result[key] = id;
        if (load.has(id)) load.set(id, load.get(id) + 1);
      } else {
        result[key] = '';
        choices[i] = members.filter(m => isAvailable(m, key)).map(m => m.id);
        if (choices[i].length) open.push(i);
      }
    }
  }

  // Break ties by avoiding a double duty first, then a late/early pair.
  function clashes(i, id) {
    const other = i % 2 ? i - 1 : i + 1;
    const overnight = nights.get(i);
    return (result[keys[other]] === id ? 3 : 0) +
      (result[keys[overnight]] === id ? 1 : 0);
  }

  // Fill the least flexible duties first. A chain of reassignments can
  // reach a less busy member without moving any locked duty or leaving a gap.
  open.sort((a, b) => choices[a].length - choices[b].length || a - b);
  for (const i of open) {
    const via = new Map();
    const queue = [i];
    let best;
    for (const slot of queue) {
      for (const id of choices[slot]) {
        if (via.has(id)) continue;
        via.set(id, slot);
        if (best === undefined || load.get(id) < load.get(best) ||
            (load.get(id) === load.get(best) && via.get(best) === slot &&
             clashes(slot, id) < clashes(slot, best))) best = id;
        for (const held of movable.get(id)) queue.push(held);
      }
    }
    load.set(best, load.get(best) + 1);
    while (best) {
      const slot = via.get(best);
      const previous = result[keys[slot]];
      if (previous) movable.get(previous).delete(slot);
      result[keys[slot]] = best;
      movable.get(best).add(slot);
      best = previous;
    }
  }

  // Improve spacing without reducing fairness. Giving one duty to someone
  // exactly one behind exchanges their totals. A swap leaves both unchanged.
  for (const i of open) {
    const a = result[keys[i]];
    const penalty = clashes(i, a);
    if (!penalty) continue;
    const alt = choices[i].find(id => load.get(id) === load.get(a) - 1 && clashes(i, id) < penalty);
    if (alt) {
      result[keys[i]] = alt;
      load.set(a, load.get(a) - 1);
      load.set(alt, load.get(alt) + 1);
      continue;
    }
    for (const j of open) {
      const b = result[keys[j]];
      if (a === b || !choices[i].includes(b) || !choices[j].includes(a)) continue;
      const before = clashes(i, a) + clashes(j, b);
      result[keys[i]] = b;
      result[keys[j]] = a;
      if (clashes(i, b) + clashes(j, a) < before) break;
      result[keys[i]] = a;
      result[keys[j]] = b;
    }
  }
  return result;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { allocateRota, isAvailable };

},
"core/tape":function(module,exports,require){
'use strict';
// Tape measurements are in cm. The Large Black Pig Breeders Club's 69.3 factor uses metres.
// https://www.largeblackpigs.org.uk/frequently-asked-questions
const tape=(()=>{
 const ok=(pass,text)=>{if(!pass)throw Object.assign(new Error(text),{status:400})};
 const round=n=>Math.round((n+1e-9)*10)/10;
 const validDay=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const field=(v,n)=>{ok(typeof v==='string'&&v.trim().length<=n,'Check the name or notes.');return v.trim()};
 function estimate(girth,length){
  for(const n of [girth,length])ok(Number.isFinite(n)&&n>=10&&n<=300&&Math.abs(n*10-Math.round(n*10))<1e-7,'Use centimetres from 10 to 300, with at most one decimal place.');
  const kg=round(69.3*(girth/100)**2*(length/100));
  ok(kg>=0.1&&kg<=999,'Check the measurements and units.');
  return kg;
 }
 const newPig=n=>({id:'p'+n,name:'Pig '+n});
 const list=g=>g.pigs||Array.from({length:g.count},(_,i)=>newPig(i+1));
 const active=g=>list(g).filter(p=>!p.left);
 const dayAt=(g,d)=>g.measurements.find(m=>m.day===d);
 const get=(g,d,id)=>dayAt(g,d)?.readings?.find(r=>r.id===id);
 function resize(g,count,remove){
  const all=list(g),current=active(g),change=count-current.length;
  if(change<0){
   ok(Array.isArray(remove)&&new Set(remove).size===-change&&remove.length===-change&&remove.every(id=>current.some(p=>p.id===id)),'Choose exactly which pigs are leaving this group.');
   return all.map(p=>remove.includes(p.id)?{...p,left:true}:p);
  }
  const result=all.slice(),names=new Set(all.map(p=>p.name.toLowerCase()));
  let n=all.length;
  for(let i=0;i<change;i++){
   const item=newPig(++n);
   while(names.has(item.name.toLowerCase()))item.name+=' +';
   names.add(item.name.toLowerCase());result.push(item);
  }
  return result;
 }
 function rename(g,pigId,name){
  const animals=list(g),next=field(name,32);
  ok(next&&animals.some(x=>x.id===pigId&&!x.left),'Enter the pig’s name or tag.');
  ok(!animals.some(x=>x.id!==pigId&&x.name.toLowerCase()===next.toLowerCase()),'Use a different name or tag for each pig in the group.');
  return animals.map(x=>x.id===pigId?{...x,name:next}:x);
 }
 function edit(g,action,p,today){
  const pig=list(g).find(x=>x.id===p.pig);
  ok(pig,'Choose a pig.');
  if(action==='growRename'){g.pigs=rename(g,p.pig,p.name);return}
  const day=p.day;
  ok(validDay(day)&&day>=(g.born||'1900-01-01')&&day<=today,'Choose a valid date on or after birth and no later than today.');
  const row=dayAt(g,day),old=get(g,day,p.pig);
  ok(!row||Array.isArray(row.readings),'A group average already exists for this day. Choose another date or review that entry.');
  ok(row||g.measurements.length<2000,'Review the group history before adding dates.');
  const readings=(row?.readings||[]).filter(x=>x.id!==p.pig);
  let pigs=list(g);
  if(action==='growMeasure'){
   ok(!pig.left,'This pig has left the group.');
   ok(!old||p.replace===true,'This pig has an entry on that day. Open it to make a correction.');
   ok(!row||old||(!row.roster||row.roster.includes(p.pig)),'The group has changed. Choose another date.');
   const kg=estimate(p.girth,p.length);
   if(p.name!==undefined&&p.name!==pig.name)pigs=rename(g,p.pig,p.name);
   readings.push({id:p.pig,girth:p.girth,length:p.length,kg,note:field(p.note??'',200)});
  }else{
   ok(action==='growDeleteReading'&&old&&p.confirmed===true,'Confirm which measurement to remove.');
  }
  const rows=g.measurements.filter(m=>m!==row);
  if(readings.length){
   const roster=row?.roster||active(g).map(p=>p.id);
   const kg=round(readings.reduce((n,r)=>n+r.kg,0)/readings.length);
   rows.push({day,kg,sample:readings.length,roster,readings,note:'Tape estimate · '+readings.length+' of '+roster.length+' measured'});
  }
  g.pigs=pigs;g.measurements=rows.sort((a,b)=>a.day.localeCompare(b.day));
 }
 function individual(g,pig){
  return {name:pig.name,count:1,target:g.target,born:g.born,individual:true,measurements:g.measurements.flatMap(m=>{
   const r=m.readings?.find(x=>x.id===pig.id);
   return r?[{...r,day:m.day,sample:1,note:r.girth+' cm girth · '+r.length+' cm long'+(r.note?' · '+r.note:'')}]:[];
  })};
 }
 function whole(groups){
  const all=groups.filter(g=>!g.archived),count=all.reduce((v,g)=>v+g.count,0),byDate=new Map();
  for(const g of all)for(const m of g.measurements){
   const line=byDate.get(m.day)||{day:m.day,sum:0,sample:0,groups:0};
   line.sum+=m.kg*m.sample;line.sample+=m.sample;line.groups++;byDate.set(m.day,line);
  }
  const measurements=Array.from(byDate.values(),m=>({day:m.day,kg:round(m.sum/m.sample),sample:m.sample,note:m.groups+' of '+all.length+' groups recorded that day'})).sort((a,b)=>a.day.localeCompare(b.day));
  const measured=all.filter(g=>g.measurements.length),represented=measured.reduce((n,g)=>n+g.count,0);
  const total=measured.reduce((n,g)=>n+g.measurements.at(-1).kg*g.count,0);
  const dates=measured.map(g=>g.measurements.at(-1).day).sort();
  const sampled=measured.reduce((n,g)=>n+g.measurements.at(-1).sample,0);
  return {name:'Whole herd',count,measurements,represented,sampled,dates,estimate:represented?round(total/represented):null,total:represented?round(total):null};
 }
 return {estimate,active,list,resize,get,dayAt,edit,individual,whole,round};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=tape;

},
"core/rations":function(module,exports,require){
'use strict';
// Shared by the lead's live calculator, offline queue and server.
// Use integer grams when adding components. No nutritional equivalence is inferred.
const pigRations=(()=>{
 const maxItems=8;
 function check(ok,msg){if(!ok)throw Object.assign(new Error(msg),{status:400})}
 const grams=n=>Number.isSafeInteger(n)&&n>=1&&n<=9999000;
 const kg=n=>Number.isFinite(n)&&n>=0.01&&n<=9999&&Math.abs(n*1000-Math.round(n*1000))<1e-6;
 function readExtras(g,raw,base){
  const out={};
  check(raw.supplements===undefined||Array.isArray(raw.supplements)&&raw.supplements.length<=maxItems,'Check the list of supplements.');
  const names=new Set([base.product.toLowerCase()]);
  const supplements=(raw.supplements||[]).map(item=>{
   check(item&&typeof item.name==='string'&&item.name.trim()&&item.name.length<=48,'Enter a product name for each supplement.');
   const name=item.name.trim(),key=name.toLowerCase();
   check(!names.has(key),'List each product only once.');
   names.add(key);
   check(typeof item.enabled==='boolean'&&['pig','group'].includes(item.basis),'Choose whether each supplement is per pig or per group.');
   check(grams(item.rate),'Enter the approved daily supplement amount in whole grams.');
   const reduce=item.reduce??0;
   check(reduce===0||grams(reduce),'Enter the agreed main feed reduction in whole grams.');
   return {name,enabled:item.enabled,basis:item.basis,rate:item.rate,reduce};
  });
  if(supplements.length)out.supplements=supplements;
  if(raw.manual!==undefined){
   const m=raw.manual;
   check(m&&m.count===g.count&&kg(m.baseKg),'Check the head count and manual main feed amount for the group.');
   check(Array.isArray(m.grams)&&m.grams.length===supplements.length&&
    supplements.every((s,i)=>s.enabled?grams(m.grams[i]):m.grams[i]===0),'Enter the total grams of each included supplement for the group.');
   out.manual={count:g.count,baseKg:m.baseKg,grams:m.grams.slice()};
  }
  if(raw.instructions!==undefined){
   check(typeof raw.instructions==='string'&&raw.instructions.length<=240,'Keep the mixing instructions to 240 characters.');
   if(raw.instructions.trim())out.instructions=raw.instructions.trim();
  }
  return out;
 }
 function mix(g,f,baseKg,rate,explain,round){
  const supplements=f.supplements||[],manual=f.manual;
  const active=supplements.flatMap((s,i)=>s.enabled?[{...s,i}]:[]);
  const reduction=active.reduce((n,s)=>n+s.reduce,0);
  const calculated=Math.round(baseKg*1000)-reduction;
  check(calculated>=10,'Check the agreed reductions. Leave at least 0.01 kg of main feed for this group.');
  const recommended=active.map(s=>({name:s.name,grams:s.rate*(s.basis==='pig'?g.count:1)}));
  const sum=(main,list)=>main+list.reduce((n,item)=>n+item.grams,0);
  const suggested=sum(calculated,recommended);
  check(suggested<=9999000,'Check the daily product amounts and pig count.');
  const main=manual?Math.round(manual.baseKg*1000):calculated;
  const items=manual?active.map(s=>({name:s.name,grams:manual.grams[s.i]})):recommended;
  const total=sum(main,items);
  check(total<=9999000,'The daily group amount is too large.');
  const mainWeek=main*7/1000,kg=total/1000;
  return {id:g.id,name:g.name,count:g.count,product:f.product,per:round(manual||active.length?kg/g.count:rate,3),
   kg,week:total*7/1000,mainKg:main/1000,mainWeek,items,manual:!!manual,
   suggested:{mainKg:calculated/1000,reduction,kg:suggested/1000,items:recommended},
   bag:f.bag,price:f.price,cost:f.price?round(mainWeek*f.price/f.bag):null,explain,
   ...(f.instructions?{instructions:f.instructions}:{})};
 }
 function forFeeder({id,name,count,product,kg,mainKg,items,instructions}){
  return {id,name,count,product,kg,...(items.length?{mainKg,items}:{}),...(instructions?{instructions}:{})};
 }
 return {readExtras,mix,forFeeder,maxItems};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=pigRations;

},
"web-src/main":function(module,exports,require){
'use strict';
const {React,h,Button,Chip,Icon,Card,Row,Stack,Heading,Hint,Title,Txt}=require("web-src/ui");
const {useState,useEffect,useRef}=React;
const {createClient}=require("web-src/sync");
const {farmDate}=require("core/operations");
const pages={...require("Day"),...require("Care"),...require("Team"),...require("Growth"),...require("Notes"),More};
const leadOnly=new Set(['Start','Growth','Team','Rations','Notes']);
const tabs=[['Today','home','Today'],['Rota','calendar','Rota'],['Care','book','Care'],['Growth','pig','Pigs'],['More','more','More']];
const tabFor={Report:'Care',Contacts:'Care',Inbox:'Care',Rations:'Growth',Notes:'More',Team:'More',Start:'More',History:'Today',Review:'More'};
const landing=s=>s&&s.me.role==='lead'&&!s.db.settings.ready?s.db.settings.planning?'Growth':'Start':'Today';
function Install(){
 return h('details',{className:'install'},h('summary',null,h(Icon,{name:'share',size:18}),'Add to Home Screen'),
  h('p',null,'On iPhone, open this page in Safari. Tap Share, then Add to Home Screen. Switch on Open as Web App if shown and tap Add.'),
  h('p',null,'On Android, open this page in Chrome. Tap the three-dot menu, then Add to Home screen or Install app.'),
  h('p',null,'Open the new icon before entering your one-use code. Your browser and the Home Screen app may store sign-ins separately.'));
}
function Welcome({client,error,clear,available}){
 const [code,input]=useState(''),[busy,checking]=useState(false);
 async function submit(e){
  e.preventDefault();if(busy||!code.trim()||!available)return;
  clear();checking(true);try{await client.login(code)}finally{checking(false)}
 }
 return h('main',{className:'welcome'},
  h('div',{className:'join'},
   h('header',{className:'landscape'},
    h('div',{className:'place'},'Uffculme  ·  Devon'),
    h('h1',null,'Clay Lane Pigs'),h('img',{src:'paddock.svg',alt:'Two spotted pigs in a Devon paddock',width:640,height:292})),
   h('div',{className:'entry'},
    h('form',{onSubmit:submit},
     h('h2',null,client.locked?'Sign back in':'Member sign-in'),
     h('p',null,client.locked?'Use a new code for the same person to recover waiting changes.':'Use the one-use code from your duty lead.'),
     h('input',{'aria-label':'One-use code',type:'password',placeholder:'Enter your code',value:code,onChange:e=>{input(e.target.value);clear()},autoComplete:'one-time-code',maxLength:100,autoCapitalize:'none',spellCheck:false,disabled:busy||!available}),
     error?h('p',{role:'alert',className:'error'},error):null,
     !available?h(Button,{label:'Retry browser storage',onPress:()=>location.reload()}):
     h('button',{type:'submit',className:'btn primary',disabled:busy||!code.trim()},h(Icon,{name:'lock-closed',size:18}),busy?'Checking…':'Sign in')),
    h('div',{className:'divider'},'or'),
    h(Button,{tone:'secondary',label:'Open practice farm',icon:'pig',disabled:busy,onPress:()=>{clear();client.practice(1)}}),
    h('p',{className:'explain'},'Try the checklist with 12 sample pigs. No code needed.'),
    h(Install))));
}
function More({me,db,lead,go,practice,client,online,offlineReady,toast}){
 const name=db.members.find(m=>m.id===me.id)?.name;
 const link=(label,view,icon)=>h(Button,{label,icon,tone:'secondary',onPress:()=>go(view)});
 return h(Stack,null,h(Title,null,'Farm & settings'),
  h(Card,{tone:'green'},h(Heading,null,name),h(Hint,null,(lead?'Duty lead':'Feeder')+' · '+(practice?'Practice farm':'Shared farm')),
   lead&&link('People & availability','Team','people'),link('Contacts','Contacts','call'),link('Feed history','History','time')),
  lead&&h(Card,null,h(Heading,null,'Pig management'),
   !db.settings.ready&&!db.settings.planning&&link('Set up the farm','Start','leaf'),
   link('Growth & weighing','Growth','pig'),link('Rations & supplements','Rations','leaf'),link('Daily instructions','Notes','clipboard')),
  practice?h(Card,null,h(Heading,null,'Practice farm'),h(Txt,null,'Changes here disappear when you exit or refresh. No one receives a message.'),
   h(Button,{label:'Start again',onPress:()=>{if(confirm('Reset the practice farm?'))client.practice(1).then(()=>go('Today'))}}),
   h(Button,{label:'Exit practice',tone:'secondary',onPress:client.exit})):
   h(Card,null,h(Heading,null,'This device'),
    h(Txt,null,online?'Connected to the shared farm.':'Offline. Keep this app on your phone and reopen it when signal returns.'),
    h(Hint,null,offlineReady?'The app is saved for offline use. Open it again with signal to send pending changes.':'Keep the page open until offline saving is available.'),
    h(Hint,null,'Clearing website data can remove unsent changes. Only use this on a trusted device. Check the inbox for reports. There are no push alerts.'),
    h(Button,{label:'Sync now',icon:'refresh',onPress:async()=>{if(await client.sync())toast(client.session?.review.length?'Check your unapplied changes.':'Farm up to date.')}}),
    h(Button,{label:'Sign out',tone:'secondary',onPress:()=>{if(confirm('You will need a new code to return. Check another lead can issue one before signing out.'))client.logout()}})),
  h(Install));
}
function Shell({client,session:s,toast,offlineReady,today}){
 const {db,me,practice}=s,lead=me.role==='lead'&&me.id==='m0',online=client.online;
 const [page,setPage]=useState(()=>({name:landing(s),params:{},key:0}));
 const go=(name,params={})=>{
  if(!pages[name]||leadOnly.has(name)&&!lead)name='Today';
  if(['Growth','Rations'].includes(name)&&!client.session?.db.settings.ready&&!client.session?.db.settings.planning)name='Start';
  setPage(old=>({name,params,key:old.key+1}));
 };
 useEffect(()=>{window.scrollTo(0,0);document.title='Clay Lane Pigs · '+(page.name==='Growth'?'Pigs':page.name)},[page.key,today]);
 const name=page.name;
 const Screen=pages[name],active=tabFor[name]||name;
 const count=db.issues.filter(i=>!i.resolved).length;
 const {queue,review}=s;
 const props={today,db,me,lead,solo:!!practice&&name==='Team',practice:!!practice,session:s,go,params:page.params,
  send:client.send,command:client.command,ack:client.ack,online,toast,client,offlineReady};
 return h('div',{className:'farm'},
  h('header',{className:'top'},
   h('div',{className:'bar'},
    h('button',{className:'brand',onClick:()=>go('Today')},h('img',{src:'icon.png',alt:''}),h('span',null,'Clay Lane Pigs',h('small',null,practice?'Practice farm · sample data':!online?'Offline':queue.length?'Sending changes…':db.members.find(m=>m.id===me.id)?.name+' · Connected'))),
    practice?h('button',{className:'exit',onClick:client.exit},'Exit'):h('button',{className:'inbox','aria-label':'Inbox, '+count+' open reports',onClick:()=>go('Inbox')},h(Icon,{name:'mail'}),count?String(count):null)),
   practice&&h('div',{className:'roles'},['Lead','Feeder','Cover'].map((label,role)=>h('button',{type:'button',key:label,'aria-pressed':role===client.role,onClick:()=>client.switchRole(role)},label)))),
  h('main',{className:'content stack','data-screen':name},
   !practice&&(!online||queue.length>0||review.length>0)?h(Card,{tone:'warn'},
    queue.some(i=>i.action==='report')&&h(Txt,null,'Report waiting to send. Call the lead for urgent help.'),
    review.length>0&&h(Button,{label:'Review unapplied changes ('+review.length+')',onPress:()=>go('Review')}),
    (!online||queue.length>0)&&h(Button,{tone:'secondary',label:(online?'Sync now':'Offline · retry')+(queue.length?' ('+queue.length+' waiting)':''),onPress:()=>client.sync()})):null,
   h(Screen,{...props,key:page.key+'-'+today})),
  h('nav',{'aria-label':'Farm'},tabs.filter(([key])=>key!=='Growth'||lead).map(([key,icon,label])=>h('button',{key,onClick:()=>go(key),'aria-current':key===active?'page':undefined},h(Icon,{name:icon,size:24}),label))));
}
function App(){
 const [,paint]=useState(0),[loaded,load]=useState(false),[available,enable]=useState(true),[notice,note]=useState(''),[offlineReady,setReady]=useState(false);
 const [today,day]=useState(farmDate);
 const timer=useRef(null);
 function toast(text){note(text);clearTimeout(timer.current);timer.current=setTimeout(()=>note(''),7500)}
 const [client]=useState(()=>createClient({onError:toast,onChange:()=>paint(i=>i+1)}));
 useEffect(()=>{
  client.init().then(ok=>{enable(ok);load(true)});
  const tick=()=>{day(farmDate());if(client.locked)paint(i=>i+1)};
  const clock=setInterval(tick,30000);
  document.addEventListener('visibilitychange',tick);
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>setReady(true)).catch(()=>setReady(false));
  return ()=>{clearInterval(clock);document.removeEventListener('visibilitychange',tick);client.dispose()};
 },[]);
 const s=client.session;
 if(!loaded)return h('div',{className:'loading'},'Opening Clay Lane Pigs…');
 if(!s)return h(Welcome,{client,error:notice,clear:()=>note(''),available});
 return h(React.Fragment,null,notice&&h('button',{role:'status',className:'toast',onClick:()=>note('')},notice),
   h(Shell,{client,session:s,key:(s.practice?'practice':'live')+s.me.id,toast,today,offlineReady}));
}
window.ReactDOM.createRoot(document.getElementById('app')).render(h(App));

},
"web-src/ui":function(module,exports,require){
'use strict';
const React=window.React, h=React.createElement;
const colors={ink:'#233b2d',muted:'#596759',paper:'#fffef8',cream:'#f8f5e9',line:'#d7dcc9',green:'#284d38',sage:'#e7efd9',red:'#963b2a',rose:'#fff0e6',oat:'#f4ebd0',gold:'#aa5526',white:'#fff'};
function uid(prefix=''){return prefix+crypto.randomUUID().replace(/-/g,'')}
function style(v){
 if(typeof v==='function')v=v({pressed:false});
 const r=Object.assign({},...[v].flat(5).filter(Boolean));
 for(const side of ['padding','margin']){
  for(const [key,a,b] of [['Horizontal','Left','Right'],['Vertical','Top','Bottom']]){
   if(r[side+key]!=null){r[side+a]=r[side+b]=r[side+key];delete r[side+key]}
  }
 }
 if(r.borderWidth)r.borderStyle='solid';
 if(r.borderTopWidth)r.borderTopStyle='solid';
 if(typeof r.lineHeight==='number')r.lineHeight=r.lineHeight+'px';
 if(Array.isArray(r.fontVariant)){r.fontVariantNumeric='tabular-nums';delete r.fontVariant}
 if(Array.isArray(r.transform))r.transform=r.transform.map(t=>Object.entries(t).map(([k,v])=>k+'('+v+')').join(' ')).join(' ');
 if(typeof r.fontSize==='number')r.fontSize=Math.max(r.fontSize,12)/16+'rem';
 return r;
}
const paths={
 home:'M3 10 12 3l9 7v10H15v-7H9v7H3z',calendar:'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4M7 14h2m3 0h2m3 0h.2M7 17h2m3 0h2',
 book:'M12 6Q8 3 2 5v15q5-2 10 0 5-2 10 0V5q-6-2-10 1v14M5 10h4m-2-2v4',
 pig:'M4 10q1-3 4-3l2-3 1 2c7-1 10 3 9 8l-1 5h-3l-.6-2H9l-1 2H5l-.5-3H2v-5h2zM7 11h.2M20 10q3 0 2-3',
 more:'M5 12h.1M12 12h.1M19 12h.1',mail:'M2 5h20v14H2zM3 6l9 7 9-7',
 people:'M14 20v-2a6 5 0 0 0-12 0v2M8 10a3.5 3.5 0 1 1 .1 0M16 4q6 3 0 6M17 14q5 1 5 6',
 call:'M7 3H3q-1 14 15 18l3-4-5-4-3 2q-3-2-4-5l2-2z',
 'alert-circle':'M12 3a9 9 0 1 0 .1 0M12 7v6m0 3v.2', time:'M12 3a9 9 0 1 0 .1 0M12 6v6l4 2',
 'chevron-down':'m6 9 6 6 6-6','chevron-up':'m6 15 6-6 6 6','chevron-back':'m15 6-6 6 6 6','chevron-forward':'m9 6 6 6-6 6',
 'checkmark-circle':'M12 3a9 9 0 1 0 .1 0M7 12l4 4 6-7',check:'m5 12 5 5 9-10',add:'M5 12h14M12 5v14',
 camera:'M2 7h5l2-3h6l2 3h5v13H2zM12 10a3.5 3.5 0 1 0 .1 0',
 images:'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M15 8a1 1 0 1 0 .1 0',
 'lock-closed':'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 share:'M12 15V3M8 7l4-4 4 4M6 10H4v11h16V10h-2',
 leaf:'M5 18Q0 6 20 3q1 18-13 16M3 21 15 9',refresh:'M21 11a9 9 0 1 0-2 7M21 4v7h-7',
 create:'m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4',clipboard:'M7 4H4v17h16V4h-3M8 3h8v4H8zM8 12h8M8 16h5'
};
function Icon({name,size=21,color='currentColor'}){
 let n=String(name).replace(/-outline$/,'');
 n=({'add-circle':'add','person-add':'people','bar-chart':'pig','ellipsis-horizontal':'more',today:'calendar',reader:'book',nutrition:'leaf'})[n]||n;
 if(!paths[n])return null;
 return h('svg',{viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:color,strokeWidth:n==='more'?4:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:paths[n]}));
}
const block=(tag,cls)=>function Block(p){return h(tag,{className:cls,style:style(p.style),...p['aria-live']&&{'aria-live':p['aria-live']}},p.children)};
const Txt=block('p','txt'),Title=block('h1','title'),Heading=block('h2','heading'),Label=block('div','label'),Hint=block('p','hint'),Text=block('span','text'),View=block('div','stack');
function Stack({gap=12,style:s,children}){return h('div',{className:'stack',style:style([{gap},s])},children)}
function Row({gap=8,style:s,children}){return h('div',{className:'row',style:style([{gap},s])},children)}
function Card({gap=12,tone='',style:s,children}){return h('section',{className:'card stack '+tone,style:style([{gap},s])},children)}
function Pressable(p){return h('button',{type:'button',className:'plain stack',style:style(p.style),disabled:p.disabled,onClick:p.onPress,'aria-label':p.accessibilityLabel,'aria-pressed':p.accessibilityState?.selected},p.children)}
function Image({source,accessibilityLabel,style:s}){return h('img',{src:source?.uri||source,alt:accessibilityLabel||'',style:{objectFit:'contain',...style(s)}})}
function Button({label,children,icon,onPress,style:s,disabled,tone='primary',accessibilityLabel}){return h('button',{type:'button',className:'btn '+tone,style:style(s),onClick:onPress,disabled,'aria-label':accessibilityLabel},icon&&h(Icon,{name:icon}),h('span',null,label??children))}
function Chip({label,onPress,selected=false,style:s,disabled}){return h('button',{type:'button',className:'chip','aria-pressed':selected,style:style(s),onClick:onPress,disabled},label)}
function Check({label,hint,onPress,checked=false,disabled,style:s}){return h('button',{type:'button',className:'check',role:'checkbox','aria-checked':!!checked,disabled,onClick:onPress,style:style(s)},h('span',{className:'box'},checked&&h(Icon,{name:'check'})),h('span',null,label,hint&&h('small',null,hint)))}
function Field(p){
 const {value,label,hint,multiline,keyboardType,onChangeText,secureTextEntry,maxLength,autoCapitalize,autoComplete,placeholder,accessibilityLabel}=p;
 const mode=({'phone-pad':'tel','decimal-pad':'decimal','number-pad':'numeric','email-address':'email'})[keyboardType];
 return h('label',{className:'field stack',style:style(p.containerStyle)},label&&h(Label,null,label),h(multiline?'textarea':'input',{
  value:String(value??''),placeholder,autoCapitalize,autoComplete:autoComplete||'off',maxLength,inputMode:mode,'aria-label':accessibilityLabel||label||placeholder,
  type:multiline?undefined:secureTextEntry?'password':'text',onChange:e=>onChangeText(e.target.value),style:style(p.style)
 }),hint&&h(Hint,null,hint));
}
const Alert={alert(title,body,options){
 const text=[title,body].filter(Boolean).join('\n\n');
 if(!options?.length)return window.alert(text);
 if(window.confirm(text))return options.at(-1).onPress?.();
}};
const Linking={async openURL(url){
 if(/^tel:\+?\d+$/.test(url))location.href=url;
 else if(/^https:\/\//.test(url))window.open(url,'_blank','noopener,noreferrer');
 else throw Error('Unsupported address.');
}};
const Share={async share({message}){
 if(navigator.share)return navigator.share({text:message});
 await navigator.clipboard.writeText(message);window.alert('Invitation copied. Only share it with the intended person.');
}};
module.exports={React,h,colors,uid,Stack,Row,Card,Title,Heading,Label,Txt,Hint,Button,Field,Chip,Check,Icon,Text,View,Pressable,Image,Alert,Linking,Share};

},
"web-src/photos":function(module,exports,require){
'use strict';

// File inputs let the system handle permission and camera UI within the
// original tap. The browser may offer the gallery if no camera is present.
function chooseFile(camera) {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (camera) input.setAttribute('capture', 'environment');
    input.hidden = true;
    let timer, finished = false;
    function finish(file, error) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      window.removeEventListener('focus', returned);
      window.removeEventListener('pagehide', cancel);
      input.removeEventListener('change', takeFile);
      input.removeEventListener('cancel', cancel);
      input.remove();
      if (error) reject(error);
      else resolve(file);
    }
    function cancel() { finish(null); }
    function takeFile() { finish(input.files?.[0] || null); }
    // Older engines without a cancel event regain focus before change.
    function returned() { clearTimeout(timer); timer = setTimeout(takeFile, 1000); }
    if (!('oncancel' in input)) window.addEventListener('focus', returned);
    window.addEventListener('pagehide', cancel);
    input.addEventListener('change', takeFile);
    input.addEventListener('cancel', cancel);
    document.body.appendChild(input);
    try { input.click(); } catch (error) { finish(null, error); }
  });
}

async function pick(camera) {
  const file = await chooseFile(camera);
  if (!file) return {canceled: true, assets: null};
  if (!file.size || file.size > 40 * 1024 * 1024 ||
      (file.type && !/^image\/(?:jpe?g|png|webp|gif|avif|heic|heif|bmp)$/i.test(file.type))) {
    throw Error('Choose a smaller, supported image.');
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error('This browser could not read the photo.'));
      image.src = url;
    });
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height || width * height > 65000000) throw Error('Choose a smaller photo.');
    // Care passes this opaque handle straight to manipulate(). No blob URL
    // is retained even if the user abandons the report during decoding.
    return {canceled: false, assets: [{uri: image, width, height}]};
  } finally {
    image.onload = image.onerror = null;
    URL.revokeObjectURL(url);
  }
}

function manipulate(image) {
  const width = image.naturalWidth, height = image.naturalHeight;
  let scale = 1;
  return {
    resize(size) {
      scale = Math.min(1, (size.width || width) / width, (size.height || height) / height);
      return this;
    },
    async renderAsync() {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      function release() { canvas.width = canvas.height = 0; }
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error('Photo conversion is unavailable.');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      } catch (error) {
        release();
        throw error;
      }
      return {
        async saveAsync({compress}) {
          // Encode only pixels. Original filename and EXIF data stay local.
          const data = canvas.toDataURL('image/jpeg', compress);
          const prefix = 'data:image/jpeg;base64,';
          if (!data.startsWith(prefix)) throw Error('JPEG conversion failed.');
          return {base64:data.slice(prefix.length)};
        },
        release
      };
    },
    release() { image.removeAttribute('src'); }
  };
}

module.exports = {
  requestCameraPermissionsAsync: async () => ({granted:true}),
  launchCameraAsync: () => pick(true),
  launchImageLibraryAsync: () => pick(false),
  SaveFormat: {JPEG:'jpeg'},
  ImageManipulator: {manipulate}
};

},
"web-src/sync":function(module,exports,require){
'use strict';

const J = require("Journal");
const practice = require("Practice");
const namespace = 'clay-lane-web-v1';
const storageFailure = 'Could not save on this phone. Check browser storage and retry.';
const otherTab = 'Another tab changed the farm. Check the updated record before trying again.';
const uuid = () => crypto.randomUUID();

// A new non-extractable key and ciphertext are committed atomically. This
// avoids plaintext tokens in web storage. An unlocked browser profile still
// has access to the record, so only sign in on a device you trust.
async function seal(value) {
  const key = await crypto.subtle.generateKey({name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const data = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, bytes);
  return {key,iv,data};
}
async function open(box) {
  const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:box.iv},box.key,box.data);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function browserStore() {
  async function transaction(edit) {
    const db = await new Promise((resolve,reject)=>{
      const req = indexedDB.open(namespace,1);
      req.onupgradeneeded = () => req.result.createObjectStore('farm');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx = db.transaction('farm',edit?'readwrite':'readonly');
        const table = tx.objectStore('farm');
        const request = table.get('session');
        let result;
        request.onsuccess = () => {
          const saved = request.result || {version:null,box:null};
          result = edit ? edit(table,saved.version) : saved;
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }
  return {
    async read(){
      const {version,box} = await transaction();
      return {version,value:box ? await open(box) : null};
    },
    async write(expected,value){
      const box = value===null ? null : await seal(value);
      const version = uuid();
      return transaction((table,current)=>{
        if (current!==expected) return false;
        table.put({version,box},'session');
        return version;
      });
    }
  };
}

const siteOrigin='https://nv54k72fvt-hash.github.io';
const relay='https://vamcquxfagobgijrsdcf.supabase.co/functions/v1/clay-web';
async function request(host,path,body,session) {
  if (host!==siteOrigin || location.origin!==siteOrigin || !location.pathname.startsWith('/clay-lane-pigs/')) {
    throw Error('Open the secure Clay Lane Pigs address.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),12000);
  try {
    const res = await fetch(relay+'/api/'+path,{
      method:body===undefined?'GET':'POST',
      credentials:'omit', mode:'cors', cache:'no-store', redirect:'error',
      referrerPolicy:'no-referrer', signal:controller.signal,
      headers:{Accept:'application/json','Content-Type':'application/json',
        ...(session?{'X-Clay-Session':session.token,'X-Clay-Member':session.me.id}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})
    });
    if(res.status===204) return null;
    if(!res.headers.get('content-type')?.includes('application/json')) throw Error('Unexpected response');
    const data=await res.json();
    if(!res.ok) throw Object.assign(Error(data.error||'Unable to sync. Try again.'),{status:res.status,data});
    return data;
  } catch(error) {
    if(error.status) throw error;
    throw Error('Could not reach the farm. Check your connection and try again.');
  } finally { clearTimeout(timeout); }
}

function createClient({onChange=()=>{},onError=()=>{},store=browserStore(),
                       http=request,host=globalThis.location?.origin,auto=true}={}) {
  let current=null, sample=null, version=null, ready=false, connected=false;
  let pending=Promise.resolve(), inFlight=0, syncing=false, poll, retry, channel;
  const active=()=> current && !current.locked && current.expires>Date.now() && current.host===host;
  const notify=()=>{try{onChange()}catch(error){console.error(error)}};
  const lock = fn => globalThis.navigator?.locks?.request ?
    navigator.locks.request(namespace,fn) : fn();
  // Serialize local edits and requests, including across same-origin tabs.
  // Persist each server receipt before progressing to the next operation.
  function run(task,silent=false) {
    const work=async()=>{
      const before=current, role=sample, network=connected;
      try { return await task(); }
      catch(error){
        if(!silent || error.status===401 || error.storage) onError(error.message);
        return false;
      } finally {
        inFlight--;
        if(before!==current || role!==sample || network!==connected) notify();
      }
    };
    inFlight++;
    pending=pending.then(work,work);
    return pending;
  }
  async function load() {
    try{
      const record=await store.read();
      if(!ready || version!==record.version){
        current=record.value;
        version=record.version;
        connected=false;
      }
      ready=true;
    }catch{
      ready=false;
      throw Object.assign(Error('Unable to open your saved farm. Check browser storage and retry.'),{storage:true});
    }
  }
  async function save(next) {
    let stamp;
    try{stamp=await store.write(version,next)}
    catch{throw Object.assign(Error(storageFailure),{storage:true})}
    if(!stamp){await load();throw Error(otherTab)}
    current=next;
    version=stamp;
    channel?.postMessage('refresh');
  }
  async function expire() {
    connected=false;
    current={...current,locked:true,token:null,db:null};
    await save(current);
  }
  async function readLatest() {
    await load();
    if(current && !current.locked && !active()) await expire();
  }
  function shared(task,silent=false,refresh=false) {
    const token=current?.token;
    return run(()=>lock(async()=>{
      if(sample) throw Error('Leave the practice farm first.');
      const old=version;
      await readLatest();
      if(!refresh && (old!==version || current?.token!==token)) throw Error(otherTab);
      if(!active()){
        if(refresh) return false;
        throw Error('Use a fresh code to sign in.');
      }
      try {return await task()}
      catch(error){
        if(error.status===401 && !current?.locked) await expire();
        throw error;
      }
    }),silent);
  }
  async function flush() {
    try {
      await J.flush(current,save,http);
      connected=true;
      return true;
    }catch(error){connected=false;throw error}
  }
  function sync(silent=false){
    if(sample || syncing) return Promise.resolve(false);
    syncing=true;
    return shared(flush,silent,true).finally(()=>{syncing=false});
  }
  function schedule(){
    if(!auto || sample || !active() || globalThis.navigator?.onLine===false) return;
    clearTimeout(retry);
    retry=setTimeout(()=>sync(true),180);
  }
  const update=()=>{
    if(!sample && !document.hidden){
      if(navigator.onLine===false) run(()=>lock(readLatest),true);
      else sync(true);
    }
  };
  const offline=()=>{
    if(connected){connected=false;notify()}
  };
  const changeTab=()=>{
    if(!sample) run(()=>lock(readLatest));
  };
  function listen(){
    if(!auto || poll || typeof window==='undefined')return;
    if(typeof BroadcastChannel!=='undefined'){
      channel=new BroadcastChannel(namespace);
      channel.onmessage=changeTab;
    }
    window.addEventListener('online',update);
    window.addEventListener('offline',offline);
    window.addEventListener('pageshow',update);
    document.addEventListener('visibilitychange',update);
    poll=setInterval(update,30000);
  }
  function dispose(){
    clearInterval(poll); clearTimeout(retry); poll=null;
    channel?.close();channel=null;
    if(typeof window==='undefined')return;
    window.removeEventListener('online',update);
    window.removeEventListener('offline',offline);
    window.removeEventListener('pageshow',update);
    document.removeEventListener('visibilitychange',update);
  }
  function roleCheck(role){
    if(!Number.isInteger(role) || !practice.roles[role]) throw Error('Choose a practice role.');
  }
  return {
    get session(){
      if(sample) return practice.view(sample);
      if(!active()) return null;
      const {token,host:unused,...view}=current;
      return view;
    },
    get online(){return !!sample || !!(active() && connected)},
    get locked(){return !sample && !!current && !active()},
    get role(){return sample?.role ?? null},
    get busy(){return !!inFlight},
    init(){return run(()=>lock(async()=>{
      await readLatest();
      listen(); schedule(); return true;
    }))},
    dispose,
    practice(role=0){return run(()=>{
      if(active()) throw Error('Sign out of the shared farm first.');
      roleCheck(role);
      sample={...practice.example(),role};
      return true;
    })},
    switchRole(role){return run(()=>{
      if(!sample) throw Error('Open the practice farm first.');
      roleCheck(role);
      sample={...sample,role};
      return true;
    })},
    exit(){return run(async()=>{
      if(!sample) return false;
      sample=null;
      await lock(readLatest);
      schedule(); return true;
    })},
    login(code){return run(()=>lock(async()=>{
      if(sample) throw Error('Leave the practice farm first.');
      if(!code?.trim()) throw Error('Enter your invitation code.');
      await readLatest();
      if(active()) throw Error('You are already signed in.');
      // Test persistence before consuming a one-use invitation.
      await save(current || {locked:true,probe:true,queue:[],review:[]});
      if(current.probe) await save(null);
      const body=J.signInRequest(code.trim(),host,current);
      const view=await http(host,'login',body);
      await save(J.connect(view,host,current));
      connected=true;
      if(current.queue.length) schedule();
      return true;
    }))},
    send(action,payload){
      if(sample){
        const role=sample.role;
        return run(()=>{
          if(!sample || sample.role!==role) throw Error('Check the current practice role.');
          sample=practice.change(sample,action,payload);
          return true;
        });
      }
      return shared(async()=>{
        if(action==='cover'){
          if(globalThis.navigator?.onLine===false) throw Error('Reconnect and confirm the handover before feeding.');
          try{
            await save(await J.cover(current,payload,uuid(),http));
            connected=true;
          }catch(error){
            connected=false;
            schedule();
            if(error.status===401)throw error;
            throw Error('Handover unconfirmed. Check with the lead before feeding.');
          }
        } else {
          await save(J.post(current,action,payload,uuid()));
          schedule();
        }
        return true;
      });
    },
    sync,
    ack(id){return shared(async()=>{
      await save({...current,review:current.review.filter(item=>item.id!==id)});
      return true;
    })},
    command(path,body){return shared(async()=>{
      if(!['invite','revoke'].includes(path) || current.me.role!=='lead') throw Error('Lead access is required.');
      if(current.queue.length) await flush();
      if(current.review.length) throw Error('Review unapplied changes first.');
      return http(host,path,body,current);
    })},
    logout(){return shared(async()=>{
      if(current.queue.length) throw Error('Sync your changes first.');
      if(current.review.length) throw Error('Check your unapplied changes first.');
      await http(host,'logout',{},current);
      await save(null);
      connected=false; return true;
    })}
  };
}

module.exports={createClient};


},
"Notes":function(module,exports,require){
const {React,h,Stack,Title,Card,Field,Hint,Txt,Button}=require("web-src/ui");const {useState}=React;
function Notes({db,send,go}){
 const {note,type,count,am,once,feeds,ready}=db.settings;
 const basic=ready&&!once&&!feeds?.length;
 const [food,setFood]=useState(type||'');
 const [head,setHead]=useState(String(count));
 const [total,setTotal]=useState(String(am));
 const [value,change]=useState(note||'');
 return h(Stack,null,h(Title,null,'Daily instructions'),h(Card,null,
  basic?h(Stack,null,h(Field,{label:'Feed product',value:food,onChangeText:setFood,maxLength:48}),h(Field,{label:'Herd size',value:head,onChangeText:setHead,keyboardType:'number-pad'}),h(Field,{label:'Total daily kg',value:total,onChangeText:setTotal,keyboardType:'decimal-pad'}),h(Hint,null,'Changes apply from the next feed that has not yet started.')):null,
  h(Txt,null,'Everyone can see these notes. Keep private contact details in Contacts.'),
  h(Field,{label:'Feeder notes',value,onChangeText:change,maxLength:500,multiline:true}),
  h(Button,{label:'Save instructions',onPress:async()=>{if(await send(basic?'settings':'instructions',basic?{type:food,count:Number(head),am:Number(total.replace(',','.')),note:value}:{note:value}))go('Today')}})));
}

module.exports={Notes}
},
"farm-url":function(module,exports,require){
module.exports={serviceRoot:()=>{throw Error('Browser transport required.')}}
},
"assets/tape.png":function(module,exports,require){
module.exports='tape.png'
}
});
