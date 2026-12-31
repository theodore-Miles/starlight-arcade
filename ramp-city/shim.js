// Online play outside Claude: on the Starlight Arcade website (Vercel) the game talks to the arcade's Supabase server instead of Claude's room.
// Inside Claude this file does nothing.
(function(){
  if(window.claude)return;
  var host=location.hostname;
  if(!/(^|\.)vercel\.app$/.test(host)&&host!=='localhost'&&host!=='127.0.0.1')return;
  var SB_URL='https://ruahkhqwmdmetnjfzzrv.supabase.co';
  var SB_KEY='sb_publishable_QMnxy6LH4U9VFhcgBlAdXQ_E5DTMrhU';
    var sbP=null;
  function loadSb(){
    if(sbP)return sbP;
    sbP=new Promise(function(res){
      function load(ver,next){var s=document.createElement('script');
        s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@'+ver+'/dist/umd/supabase.js';
        s.onload=function(){try{res(window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:false},realtime:{params:{eventsPerSecond:20},worker:true}}));}catch(e){res(null);}};
        s.onerror=function(){if(next)next();else res(null);};
        document.head.appendChild(s);}
      load('2.106.2',function(){load('2');});
    });
    return sbP;
  }
  var uid=null;try{uid=localStorage.getItem('starlight_uid');}catch(e){}
  if(!uid){uid='p'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);try{localStorage.setItem('starlight_uid',uid);}catch(e){}}
  var user={id:async function(){return uid;},me:async function(){return{id:uid};},
    profiles:async function(ids){var o={};(ids||[]).forEach(function(i){o[i]={name:''};});return o;},
    isOwner:function(){return false;},canEdit:function(){return false;},can:function(){return null;}};

  // ---------- room: who's here + where they are ----------
  function makeRoom(sb){
    var me=Math.random().toString(36).slice(2,12);
    var mine={},dirty=true,lastSend=0,lastTrack=0,handlers=[],peers=new Map(),connected=false;
    var ch=sb.channel('ramp-city-room',{config:{broadcast:{self:false},presence:{key:me}}});
    function list(){var self={peer:me,by:uid,isMe:true,sameTab:true,kind:'viewer',guest:false,presence:mine,updatedAt:Date.now()};return [self].concat(Array.from(peers.values()));}
    function emitChange(joined,left,updated){var ps=list();handlers.forEach(function(h){try{h({peers:ps,joined:joined||[],left:left||[],updated:updated||[]});}catch(e){}});}
    function send(){if(!connected)return;lastSend=Date.now();dirty=false;ch.send({type:'broadcast',event:'st',payload:{peer:me,by:uid,s:mine}});}
    ch.on('broadcast',{event:'st'},function(m){var p=m.payload||{};if(!p.peer||p.peer===me||typeof p.s!=='object')return;
      var was=peers.has(p.peer);var e={peer:String(p.peer),by:typeof p.by==='string'?p.by:null,isMe:false,sameTab:false,kind:'viewer',guest:false,presence:p.s,updatedAt:Date.now()};
      peers.set(e.peer,e);emitChange(was?[]:[e],[],was?[e]:[]);});
    ch.on('presence',{event:'join'},function(){dirty=true;});
    ch.on('presence',{event:'sync'},function(){var st;try{st=ch.presenceState();}catch(e){return;}var now=Date.now(),j=[],u=[];
      for(var key in st){if(key===me)continue;var arr=st[key]||[],last=arr[arr.length-1];if(!last||typeof last.s!=='object'||!last.s)continue;
        var cur=peers.get(key);if(cur&&now-cur.updatedAt<1500)continue;   // broadcasts are newer: keep them
        var e={peer:String(key),by:typeof last.by==='string'?last.by:null,isMe:false,sameTab:false,kind:'viewer',guest:false,presence:last.s,updatedAt:now};
        peers.set(e.peer,e);(cur?u:j).push(e);}
      if(j.length||u.length)emitChange(j,[],u);});
    ch.on('presence',{event:'leave'},function(m){var gone=[];(m.leftPresences||[]).forEach(function(lp){});var k=m.key;if(k&&peers.has(k)){gone.push(peers.get(k));peers.delete(k);}if(gone.length)emitChange([],gone,[]);});
    document.addEventListener('visibilitychange',function(){dirty=true;if(connected)send();});
    ch.subscribe(function(status){if(status==='SUBSCRIBED'){connected=true;lastTrack=Date.now();ch.track({by:uid,s:mine,t:Date.now()});dirty=true;send();}else if(status==='CLOSED'||status==='CHANNEL_ERROR'||status==='TIMED_OUT'){connected=false;}});
    setInterval(function(){
      var now=Date.now();
      if(dirty&&now-lastSend>100)send();else if(now-lastSend>2500)send();
      // presence is only a slow backup (the server kicks clients that update it too often)
      if(connected&&now-lastTrack>30000){lastTrack=now;try{ch.track({by:uid,s:mine,t:now});}catch(e){}}
      // a player in a background tab sends slowly (browsers slow down hidden tabs), so keep them while they're still connected
      var ps={};try{ps=ch.presenceState()||{};}catch(e){}
      var gone=[];peers.forEach(function(e,k){var age=now-e.updatedAt;if((age>9000&&!ps[k])||age>180000){gone.push(e);peers.delete(k);}});if(gone.length)emitChange([],gone,[]);
    },100);
    return{
      presence:async function(patch){for(var k in patch){if(patch[k]===null)delete mine[k];else mine[k]=patch[k];}dirty=true;},
      onPeers:function(h){handlers.push(h);setTimeout(function(){h({peers:list(),joined:list(),left:[],updated:[]});},0);return function(){handlers=handlers.filter(function(x){return x!==h;});};},
      peers:function(){return list();},
      connected:function(){return connected;},
      emit:async function(){},on:function(){return function(){};}
    };
  }

  var roomObj=null;
  window.claude={use:async function(name){
    var sb=await loadSb();if(!sb)return null;
    if(name==='user')return user;
    if(name==='room')return roomObj||(roomObj=makeRoom(sb));
    return null;
  }};
})();
