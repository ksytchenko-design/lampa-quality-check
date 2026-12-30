/* Lampa Quality Check v0.2.22 — manual Rutor diagnostic via HTTPS */
(function(root){
var core=(function qualityCore() {
  var U='не определён';
  function n(x){return x!==null&&x!==undefined&&x!==''&&isFinite(Number(x))&&Number(x)>0?Number(x):null;}
  function str(x){return typeof x==='string'?x.trim():'';}
  function known(x){var s=str(x);return s&&!/^(unknown|unspecified|n\/a|reserved|und)$/i.test(s)?s:'';}
  function tags(s){var o={}, t=s.tags||{};Object.keys(t).forEach(function(k){o[k.toLowerCase()]=t[k];});return o;}
  function normalize(raw){try{if(typeof raw==='string')raw=JSON.parse(raw);if(raw&&raw.response&&raw.response.metadata)raw=raw.response.metadata;if(typeof raw==='string')raw=JSON.parse(raw);return raw&&Array.isArray(raw.streams)?raw:null;}catch(e){return null;}}
  function rate(s){var b=n(s.bit_rate),t=tags(s);return b?{value:b,src:'FFprobe'}:n(t.bps||t['bps-eng'])?{value:n(t.bps||t['bps-eng']),src:'тег'}:null;}
  function fmtRate(r,video){return r?((video?r.value/1000000:r.value/1000).toFixed(video?2:0).replace('.',',')+(video?' Мбит/с':' Кбит/с')+(r.src==='тег'?'*':'')):'битрейт ?';}
  function depth(s){var d=n(s.bits_per_raw_sample);if(d)return d;var p=str(s.pix_fmt).toLowerCase(),m=p.match(/p(9|10|12|14|16)(?:le|be)?$/)||p.match(/^p[024](10|12|16)(?:le|be)?$/);if(m)return Number(m[1]);return /^(yuvj?(420|422|444|440|411|410)p|nv12|nv21|rgb24|bgr24|rgba|bgra|gray|yuyv422|uyvy422)$/.test(p)?8:null;}
  function fps(s){var r=str(s.avg_frame_rate)||str(s.r_frame_rate);function p(v){var z=String(v||'').split('/');return z.length===2?(n(z[0])&&n(z[1])?Number(z[0])/Number(z[1]):null):n(v);}return p(r)||p(s.r_frame_rate);}
  function res(w,h){if(!w||!h)return '? размер';var long=Math.max(w,h),short=Math.min(w,h);if(long>=7600&&short>=3000)return '8K';if(long>=3800&&short>=1500)return '4K';if(long>=2500&&short>=1000)return '1440p';if(long>=2000&&short>=800)return '2K';if(long>=1900&&short>=700)return '1080p';if(long>=1270&&short>=480)return '720p';return w+'×'+h;}
  function side(s){return (Array.isArray(s.side_data_list)?s.side_data_list:[]).filter(Boolean);}
  function video(s){
    var w=n(s.width),h=n(s.height),d=depth(s),tr=known(s.color_transfer),pr=known(s.color_primaries),dv=null,plus=false,master=false,cll=false;
    side(s).forEach(function(x){var t=str(x.side_data_type);if(/dovi configuration|dolby vision|dovi rpu/i.test(t)&&(!dv||n(x.dv_profile)))dv=x;if(/hdr10\+|smpte\s*2094[- ]?40/i.test(t))plus=true;if(/mastering display/i.test(t))master=true;if(/content light level/i.test(t))cll=true;});
    var dp=dv&&n(dv.dv_profile),dc=dv&&n(dv.dv_bl_signal_compatibility_id);
    var pq=tr==='smpte2084',hlg=tr==='arib-std-b67',hdr10=!!((dp===8&&dc===1)||(!dv&&pq&&pr==='bt2020'&&d===10)),hdr=[];
    if(dv)hdr.push('DV'+(dp?' '+dp+(dp===8&&[1,2,4].indexOf(dc)>=0?'.'+dc:''):''));
    if(plus)hdr.push('HDR10+');if(hdr10)hdr.push('HDR10');
    if(hlg||(dp===8&&dc===4))hdr.push('HLG');
    if(!hdr.length)hdr.push(pq?'HDR PQ':/^(bt709|smpte170m|bt470m|bt470bg|iec61966-2-1|gamma22|gamma28|bt2020-10|bt2020-12)$/.test(tr)?'SDR':'HDR ?');
    return {w:w,h:h,res:res(w,h),codec:known(s.codec_name).toUpperCase()||'кодек ?',profile:known(s.profile),depth:d,fps:fps(s),rate:rate(s),hdr:hdr,dv:!!dv,dvProfile:dp||null,dvCompat:dc||null,plus:plus,hdr10:hdr10,hlg:hlg||dp===8&&dc===4,transfer:tr,prim:pr,matrix:known(s.color_space),field:known(s.field_order),master:master,cll:cll};
  }
  function audio(s,i){
    var t=tags(s),lang=known(t.language).toLowerCase(),title=str(t.title||t.handler_name), ru=/^(ru|rus|russian|русский)(?:[-_].*)?$/i.test(lang), hint=/(?:^|[^а-яёa-z])(?:rus(?:sian)?|ru|рус(?:ский|ская|ское)?|русская озвучка)(?:$|[^а-яёa-z])/i.test(title);
    var commentary=!!(s.disposition&&Number(s.disposition.comment))||/commentary|комментар(?:ий|ии|иями|иев)/i.test(title);
    var c=known(s.codec_name).toLowerCase(),p=known(s.profile),special='';
    var evidence=[p].concat(side(s).map(function(x){return str(x.side_data_type);})).join(' ');
    if(/^(eac3|truehd)$/.test(c)&&(/atmos/i.test(evidence)||c==='eac3'&&/\bjoc\b/i.test(evidence)))special=' Atmos';else if(c==='dts'&&/dts\s*[: -]?\s*x(?![a-z])/i.test(evidence))special=' DTS:X';
    var codec=({ac3:'AC3',eac3:'EAC3',truehd:'TrueHD',dts:/DTS-HD MA|DTS-HD Master Audio/i.test(p)?'DTS-HD MA':/DTS-HD HRA|DTS-HD High Resolution/i.test(p)?'DTS-HD HRA':'DTS',aac:'AAC',flac:'FLAC',alac:'ALAC',opus:'Opus',mp3:'MP3',vorbis:'Vorbis'})[c]||(c?c.toUpperCase():'кодек ?');
    var channels=n(s.channels), layout=known(s.channel_layout), ch=layout?layout.replace(/\s*\((?:side|back)\)/gi,'').replace(/^stereo$/i,'2.0').replace(/^mono$/i,'1.0'):channels?channels+' кан.':'каналы ?';
    var type=/\b(?:dub|dubbing)\b|дубляж|дублирован/i.test(title)?'Дубляж':/\bmvo\b|многоголос/i.test(title)?'Многогол.':/\bdvo\b|двухголос/i.test(title)?'Двухгол.':/\bavo\b|одноголос|авторск/i.test(title)?'Одногол./авт.':'';
    var lossless=/^(truehd|flac|alac|wavpack|pcm_)/.test(c)||codec==='DTS-HD MA';
    return {clip:!!s.lqcClip,i:i+1,lang:lang,ru:ru,hint:!lang&&hint,comment:commentary,codec:codec+special,ch:ch,channels:channels,rate:rate(s),title:title,type:type,lossless:lossless,sample:n(s.sample_rate),depth:n(s.bits_per_raw_sample)||n(s.bits_per_sample),profile:p};
  }
  function audioRating(a){
  function result(score,reason){return {score:score,reason:reason};}
  if(!a||!a.ru||a.comment)return result(null,'Русская дорожка не подтверждена');
  if(a.codec==='EAC3 Atmos')return result(5,'Dolby Digital Plus Atmos: высотные эффекты при совместимом воспроизведении в Infuse');
  var ch=a.channels;
  if(!ch&&/^[1-9]\.[0-9]$/.test(a.ch))ch=Number(a.ch.charAt(0))+Number(a.ch.charAt(2));
  if(!ch||a.codec==='кодек ?')return result(null,'Недостаточно данных о кодеке или каналах');
  if(ch===1)return result(1,'Моно');
  if(ch===2)return result(2,'Стерео');
  if(a.lossless){
    var note=/ Atmos$| DTS:X$/.test(a.codec)?'; объектные эффекты не передаются в Infuse':'';
    return result(ch>=6?5:4,'Многоканальный звук без потерь (PCM на Apple TV)'+note);
  }
  var rate=a.rate&&a.rate.value, high=ch>=8?768000:640000;
  if(a.codec==='EAC3'&&ch>=6&&rate>=high)return result(4,'Dolby Digital Plus: высокий битрейт для числа каналов (от '+high/1000+' Кбит/с)'+(a.rate.src==='тег'?'; битрейт из тега':''));
  if(/^(AC3|EAC3|DTS|AAC|OPUS|MP3|VORBIS|WMA)/i.test(a.codec))return result(3,'Многоканальный звук со сжатием'+(a.codec==='EAC3'&&!rate?'; битрейт не определён':''));
  return result(null,'Кодек не оценён');
}
  function videoRating(v){
  function result(score,reason){return {score:score,reason:reason};}
  if(!v||!v.w||!v.h||!v.rate||!v.rate.value||!v.fps)return result(null,'Недостаточно данных о разрешении, битрейте или частоте кадров');
  var codec=v.codec.toUpperCase(), efficient=/^(HEVC|H265|AV1|VP9)$/.test(codec), avc=/^(H264|AVC|VP8)$/.test(codec), legacy=/^(MPEG2VIDEO|MPEG4|VC1|WMV3|MPEG1VIDEO)$/.test(codec);
  if(!efficient&&!avc&&!legacy)return result(null,'Кодек не оценён');
  if(v.res==='8K')return result(null,'8K: совместимость с 4K-системой не оценена');
  // Heuristic, not a measured image quality metric. Normalize to 24fps full UHD.
  var equivalent=v.rate.value/1000000*(3840*2160*24)/(v.w*v.h*v.fps);
  var high=efficient?14:avc?24:32, medium=efficient?7:avc?12:16;
  var tier=equivalent>=high?2:equivalent>=medium?1:0;
  var hdr=v.depth>=10&&(v.hdr10||v.hlg||v.transfer==='smpte2084'||v.dv&&(v.dvProfile===5||v.dvProfile===8&&[1,4].indexOf(v.dvCompat)>=0));
  var score;
  if(v.res==='4K')score=tier===2?(hdr?5:4):tier===1?(hdr?4:3):2;
  else if(/^(1080p|1440p|2K)$/.test(v.res))score=tier>=1?3:2;
  else if(v.res==='720p')score=tier>=1?2:1;
  else score=1;
  var reason=v.res+'; '+(tier===2?'высокий':tier===1?'умеренный':'низкий')+' ориентировочный битрейт для кодека и частоты кадров'+(hdr?'; HDR':v.depth?'; HDR-бонус не подтверждён':'; глубина цвета неизвестна')+(v.rate.src==='тег'?'; битрейт из тега':'');
  if(v.dvProfile===7)reason+='; DV7: возможен вывод HDR вместо Dolby Vision';
  return result(score,reason);
}
  function compare(a,b){
  var as=audioRating(a).score, bs=audioRating(b).score;
  // Hints use the same technical ranking, but remain unrated in the visible UI.
  if(as===null&&a.hint)as=audioRating(Object.assign({},a,{ru:true})).score;
  if(bs===null&&b.hint)bs=audioRating(Object.assign({},b,{ru:true})).score;
  function family(x){return /^EAC3(?: |$)/.test(x.codec)?2:/^AC3(?: |$)/.test(x.codec)?1:0;}
  return (bs||0)-(as||0)||Number(b.codec==='EAC3 Atmos')-Number(a.codec==='EAC3 Atmos')||Number(b.lossless)-Number(a.lossless)||(b.channels||0)-(a.channels||0)||family(b)-family(a)||String(a.codec).localeCompare(String(b.codec))||((b.rate||{}).value||0)-((a.rate||{}).value||0)||a.i-b.i;
}
  function plainVideo(v,warnings,notes){
  var h=[];
  if(v.dv)h.push('Dolby Vision');
  if(v.plus)h.push('HDR10+');
  if(v.hdr10&&!v.dv&&!v.plus)h.push('HDR10');
  if(v.hlg)h.push('HLG');
  if(!h.length)h.push(v.hdr[0]==='SDR'?'Без HDR':v.hdr[0]==='HDR PQ'?'HDR':'HDR не определён');
  var bitrate=v.rate?(v.rate.value/1000000).toFixed(1).replace('.',',')+' Мбит/с'+(v.rate.src==='тег'?' (тег)':''):'битрейт не определён';
  var t='Видео: '+v.res+' · '+h.join(' / ')+' · '+bitrate;
  if(warnings.length)return '⚠ '+warnings[0]+' · '+h.join(' / ');
  if(notes.length)t+=' · '+notes[0].replace('DV не подтверждён','Dolby Vision?').replace('HDR10+ не обнаружен','HDR10+?').replace('HDR не подтверждён','HDR?');
  return t;
}
  function plainAudio(a,extra){
  var c=a.codec,atmos=/ Atmos$/.test(c),dtsx=/ DTS:X$/.test(c);
  var base=c.replace(/ (?:Atmos|DTS:X)$/,'');
  var label=atmos?(base==='EAC3'?'ATMOS (Dolby Plus)':base==='TrueHD'?'TrueHD Atmos → PCM':'Dolby Atmos'):dtsx?'DTS:X':({'AC3':'Dolby Digital','EAC3':'Dolby Digital Plus','TrueHD':'Dolby TrueHD','DTS-HD MA':'DTS-HD без потерь','DTS-HD HRA':'DTS-HD','DTS':'DTS','FLAC':'FLAC без потерь','ALAC':'ALAC без потерь','AAC':'AAC','MP3':'MP3','Opus':'Opus','Vorbis':'Vorbis'})[base]||base;
  var ch=a.ch==='2.0'?'стерео':a.ch==='1.0'?'моно':/^[3-9]\.[0-9]/.test(a.ch)?'объёмный '+a.ch:a.ch==='каналы ?'?'каналы не определены':a.ch;
  var bitrate=a.rate?Math.round(a.rate.value/1000)+' Кбит/с'+(a.rate.src==='тег'?' (тег)':''):'';
  return [label,ch,bitrate,a.type].filter(Boolean).join(' · ')+(extra?' (+'+extra+')':'');
}
  function audioShort(a){return [a.codec,a.ch,fmtRate(a.rate,false),a.type].filter(Boolean).join(' · ');}
  function analyze(raw,title){
    var m=normalize(raw);if(!m)return null;
    var vv=m.streams.filter(function(s){return s&&s.codec_type==='video'&&!(s.disposition&&Number(s.disposition.attached_pic));});
    if(!vv.length)return null;
    var main=vv.filter(function(s){return s.disposition&&Number(s.disposition['default']);})[0]||vv[0],v=video(main),a=m.streams.filter(function(s){return s&&s.codec_type==='audio';}).map(audio);
    var extraDV=vv.some(function(stream){return stream!==main&&video(stream).dv;});
    var ru=a.filter(function(x){return x.ru&&!x.comment;}).sort(compare), hints=a.filter(function(x){return x.hint&&!x.comment;}).sort(compare),unknown=a.filter(function(x){return !x.lang&&!x.comment;}).length;
    var warnings=[],notes=[],t=str(title),codec=v.codec.toLowerCase();
    if(v.w&&v.h){var long=Math.max(v.w,v.h);if(/\b(?:4k|uhd|2160p)\b/i.test(t)&&long<3800)warnings.push('4K заявлено, '+v.w+'×'+v.h);if(/\b(?:8k|4320p)\b/i.test(t)&&long<7600)warnings.push('8K заявлено, '+v.w+'×'+v.h);}
    if(codec!=='кодек ?'&&/\b(?:hevc|[hx]\.?265)\b/i.test(t)&&codec!=='hevc')warnings.push('HEVC заявлен, '+v.codec);
    if(codec!=='кодек ?'&&/\b(?:avc|[hx]\.?264)\b/i.test(t)&&codec!=='h264')warnings.push('AVC заявлен, '+v.codec);
    if(codec!=='кодек ?'&&/\bav1\b/i.test(t)&&codec!=='av1')warnings.push('AV1 заявлен, '+v.codec);
    if(v.depth&&/\b10[ -]?bit\b/i.test(t)&&v.depth!==10)warnings.push('10 бит заявлено, '+v.depth+' бит');
    if(/\bSDR\b/i.test(t)&&(v.hdr10||v.plus||v.hlg||v.dv||v.transfer==='smpte2084'))warnings.push('SDR заявлено, найден HDR');
    if(/dolby[ ._-]*vision|\bdovi\b/i.test(t)&&!v.dv&&!extraDV)notes.push('DV не подтверждён');
    if(/HDR10\+/i.test(t)&&!v.plus)notes.push('HDR10+ не обнаружен');
    if(/\bHDR(?:10)?\b/i.test(t)&&!v.hdr10&&!v.dv&&!v.plus&&!v.hlg&&v.transfer!=='smpte2084')notes.push('HDR не подтверждён');
    var f=m.format||{},total=n(f.bit_rate),estimate=!total&&n(f.size)&&n(f.duration)?Number(f.size)*8/Number(f.duration):null;
    var vline=plainVideo(v,warnings,notes);
    if(!v.rate&&(total||estimate))vline=vline.replace('битрейт не определён','весь файл '+(estimate?'≈ ':'')+((total||estimate)/1e6).toFixed(1).replace('.',',')+' Мбит/с');
    if(extraDV&&!v.dv)vline+=' · DV в доп. потоке';
    if(vv.length>1&&!extraDV&&!v.dv)notes.push('Dolby Vision не подтверждён ни в одном видеопотоке');
    if(m.lqcNote)notes.push(m.lqcNote);
    if(a.some(function(x){return x.clip;}))notes.push('Язык дорожек уточнён по CLPI и ID потока');
    var aline=ru.length?'Русский: '+plainAudio(ru[0],ru.length-1):hints.length?'Русский? '+plainAudio(hints[0],hints.length-1)+' (по названию)':!a.length?'Звук: дорожек не найдено':unknown?'Русский: язык не определён':'Русский звук не обнаружен';
    return {v:v,a:a,ru:ru,hints:hints,unknown:unknown,warnings:warnings,notes:notes,vline:vline,aline:aline,videoRating:videoRating(v),audioRating:audioRating(ru[0]),partial:!v.w||!v.h||!v.depth||!v.rate||v.hdr[0]==='HDR ?'||notes.length>0,format:known(f.format_name),total:total||estimate,estimated:!!estimate,count:vv.length};
  }
  function pickFiles(files){if(!Array.isArray(files)||!files.length)return {kind:'wait'};var vids=files.filter(function(f){return f&&/\.(mkv|mk3d|mp4|avi|m4v|mov|ts|m2ts|mpg|mpeg|webm|wmv|vob|flv|asf|ogv|3gp|mxf|rmvb|mts)$/i.test(str(f.path||f.name));});if(vids.length>1)return {kind:'multiple',count:vids.length};if(!vids.length)return {kind:'unknown'};var id=n(vids[0].id);return id&&id%1===0?{kind:'single',id:id}:{kind:'unknown'};}
  function hexHash(x){var s=str(x),m=s.match(/^(?:[a-f0-9]{40}|[a-z2-7]{32})$/i)||s.match(/urn:btih:([a-f0-9]{40}|[a-z2-7]{32})(?:[&#]|$)/i);if(!m)return '';var h=m[1]||m[0];if(h.length===40)return h.toLowerCase();var out='',bits=0,b=0,abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';for(var i=0;i<h.length;i++){b=(b<<5)|abc.indexOf(h[i].toUpperCase());bits+=5;if(bits>=8){bits-=8;out+=('0'+((b>>bits)&255).toString(16)).slice(-2);}}return out;}
  return {analyze:analyze,normalize:normalize,pickFiles:pickFiles,hexHash:hexHash,fmtRate:fmtRate,depth:depth,videoRating:videoRating,audioRating:audioRating};
})();
if(typeof module==='object'&&module.exports){module.exports=core;return;}
(function installQuality(root,C){
  'use strict';
  if(!root||root.lampa_quality_check_loaded)return;
  var L=root.Lampa,$=root.jQuery||root.$;
  if(!L||!$||!L.Listener)return;
  root.lampa_quality_check_loaded=true;
  var installed=false,cache={},order=[],jobs=[],running=false,focusTimer=null,epoch=0,mode='list';
  function get(k,def){return L.Storage.get(k,def);}
  function field(k){return typeof L.Storage.field==='function'?L.Storage.field(k):get(k,'');}
  function base(){var a=get('torrserver_url',''),b=get('torrserver_url_two',''),u=String((field('torrserver_use_link')==='two'?(b||a):(a||b))||'').trim();if(!u)return '';if(!/^https?:\/\//i.test(u))u='http://'+u;return u.replace(/\/+$/,'');}
  function auth(){var v=field('torrserver_auth');if(v!==true&&v!=='true'&&v!=='1'&&v!==1)return '';var p=typeof L.Storage.value==='function'?L.Storage.value('torrserver_password',''):get('torrserver_password','');try{return 'Basic '+root.btoa(unescape(encodeURIComponent(get('torrserver_login','')+':'+p)));}catch(e){return '';}}
  function req(host,path,post,cb,limit){
    var done=false,timer,opts={dataType:'text'},token=auth();
    if(token)opts.headers={Authorization:token};
    function finish(r,e){if(done)return;done=true;root.clearTimeout(timer);cb(r,e);}
    timer=root.setTimeout(function(){finish(null,'Тайм-аут TorrServer');},limit?limit+500:32000);
    try{var q=new L.Reguest();q.timeout(limit||30000);q.native(host+path,function(raw){try{finish(typeof raw==='string'?JSON.parse(raw):raw,'');}catch(e){finish(null,'Некорректный ответ сервера');}},function(e){finish(null,'TorrServer'+(e&&e.status?' HTTP '+e.status:' недоступен'));},post?JSON.stringify(post):false,opts);}catch(e){finish(null,'Ошибка запроса TorrServer');}
  }
  function cached(k){var x=cache[k];return x&&Date.now()-x.t<600000?x.value:null;}
  function save(k,value){if(!k)return;if(!cache[k])order.push(k);cache[k]={t:Date.now(),value:value};while(order.length>150)delete cache[order.shift()];}
  function alive(job){return (!job.batch||scan===job.batch)&&job.epoch===epoch&&job.mode===mode&&job.host===base()&&job.item&&job.item.length&&$.contains(root.document,job.item[0]);}
  function probe(host,hash,id,cb){var k=host+'|'+hash+'|'+id,x=cached(k);if(x)return cb(x,'');req(host,'/ffp/'+hash+'/'+id,null,function(raw,e){var m=C.normalize(raw);if(m&&m.streams.length){save(k,m);cb(m,'');}else cb(null,e||'FFprobe не вернул данные');});}
  function linkOf(el){var a=[el.MagnetUri,el.magnet,el.magnet_uri,el.Link,el.link,el.url];for(var i=0;i<a.length;i++){var x=typeof a[i]==='string'?a[i].trim():'';if(/^magnet:\?/i.test(x))return x;}for(var j=0;j<a.length;j++){var y=typeof a[j]==='string'?a[j].trim():'';if(/^https?:\/\//i.test(y))return y;}return '';}
  function hashOf(el,link){return C.hexHash(el.torrent_hash)||C.hexHash(el.info_hash)||C.hexHash(el.InfoHash)||C.hexHash(el.hash)||C.hexHash(el.MagnetUri)||C.hexHash(link);}
  function status(panel,msg,color){panel.empty().append($('<div>').css({color:color||'#b9c3cf','white-space':'nowrap',overflow:'hidden','text-overflow':'ellipsis'}).text(msg));}
  function line(panel,t,color){panel.append($('<div>').css({color:color,'white-space':'nowrap',overflow:'hidden','text-overflow':'ellipsis'}).text(t));}
  function ratingLine(panel,t,color,rating){
  var score=rating&&rating.score;
  var palette=['','#ef8583','#e6ac75','#e7d17f','#b7dd83','#76dca1'];
  var wrap=$('<div>').css({'display':'flex','align-items':'center','gap':'.42em','min-width':'0','line-height':'1.35'});
  var bars=$('<span>').css({'display':'inline-flex','gap':'.13em','align-items':'center','flex':'0 0 auto','width':'2.2em'}).attr('title',rating?rating.reason:'Не оценено').attr('aria-label',score?'Оценка '+score+' из 5':'Не оценено');
  for(var k=0;k<5;k++)bars.append($('<span>').css({'display':'block','width':'.28em','height':'.78em','border-radius':'1px','background':score&&k<score?palette[score]:'rgba(180,195,210,.25)'}));
  var text=$('<span>').css({color:color,'min-width':'0','white-space':'nowrap','overflow':'hidden','text-overflow':'ellipsis','flex':'1 1 auto'}).text(t);
  wrap.append(bars).append(text);panel.append(wrap);
}
  function compact(panel,r){panel.empty();ratingLine(panel,r.vline,r.warnings.length?'#ff8b89':r.partial?'#ffd18a':'#eef2f6',r.videoRating);ratingLine(panel,r.aline,r.ru.length?(r.ru[0].codec==='EAC3 Atmos'?'#b3edc2':'#eef2f6'):'#ffd18a',r.audioRating);}
  function audioLabel(a,fmtRate){
  var lang=a.ru?'Русский':a.hint?'Возможно русский':/^(eng|en)(?:[-_].*)?$/i.test(a.lang)?'Английский':/^(ukr|uk)(?:[-_].*)?$/i.test(a.lang)?'Украинский':a.lang||'Язык неизвестен';
  var c=a.codec.replace(/^EAC3 Atmos$/,'Dolby Atmos (Digital Plus)').replace(/^TrueHD Atmos$/,'Dolby Atmos (TrueHD)').replace(/^EAC3$/,'Dolby Digital Plus').replace(/^AC3$/,'Dolby Digital');
  return {title:'#'+a.i+' · '+lang+' · '+c+' '+a.ch,subtitle:[a.clip?'Язык по CLPI':'',fmtRate(a.rate,false),a.sample?a.sample/1000+' кГц':'',a.depth?a.depth+' бит':'',a.lossless?'без потерь':'',a.comment?'комментарии':'',a.title||''].filter(Boolean).join(' · ')};
}
  function orderedAudio(a){return a.slice().sort(function(x,y){return Number(y.ru&&!y.comment)-Number(x.ru&&!x.comment)||Number(/ Atmos$/.test(y.codec))-Number(/ Atmos$/.test(x.codec))||x.i-y.i;});}
  function restoreFileFocus(L,root,$,scope,target,valid,attempt){
  // Let the native select finish its close and controller-stack updates first.
  root.setTimeout(function(){
    if(!valid()||!scope||!scope.length||!$.contains(root.document,scope[0]))return;
    if(L.Select&&typeof L.Select.opened==='function'&&L.Select.opened()){
      if(attempt<5)restoreFileFocus(L,root,$,scope,target,valid,attempt+1);
      return;
    }
    try{
      var active=L.Controller.enabled().name;
      if(active!=='modal'&&active!=='select')return;
      var current=L.Modal.scroll().render();
      if(current[0]!==scope[0])return;
      var focus=target&&target.length&&$.contains(root.document,target[0])?target[0]:false;
      if(typeof L.Modal.toggle==='function')L.Modal.toggle(focus||undefined);
      else L.Controller.toggle('modal');
      if(typeof L.Controller.collectionSet==='function'&&typeof L.Controller.collectionFocus==='function'){
        L.Controller.collectionSet(scope);
        L.Controller.collectionFocus(focus,scope);
      }
    }catch(e){}
  },attempt?100:0);
}
  function reportMenu(title,entries,origin){
    var scope=null, openedEpoch=epoch;try{scope=L.Modal.scroll().render();}catch(e){}
    function valid(){return mode==='file'&&epoch===openedEpoch;}
    var items=entries.map(function(a){
      // Construct text nodes rather than inserting untrusted track metadata as HTML.
      var item=$('<div class="selectbox-item selector">');
      item.append($('<div class="selectbox-item__title">').text(a.title));
      if(a.subtitle)item.append($('<div class="selectbox-item__subtitle">').text(a.subtitle));
      return {title:' ',subtitle:' ',html:item,noenter:true};
    });
    if(!L.Select||typeof L.Select.show!=='function'){
      if(L.Noty)L.Noty.show('Меню дорожек недоступно в этой версии Lampa');
      return;
    }
    L.Select.show({title:title,items:items,nomark:true,nohide:true,fullsize:true,onSelect:function(){},onBack:function(){restoreFileFocus(L,root,$,scope,origin,valid,0);}});
  }
  // Only keep the most recent launch locally. Never persist URLs or credentials.
  var lastLaunch=null,markKey='lqc.last.v1';
  var listToken=null,listTitles=[];
  function profileOf(el){
    try{
      var p=L.Account.Permit;
      if(p.sync&&p.account.profile.id!=null)return String(p.account.profile.id);
    }catch(ignore){}
    return String((el.timeline||{}).profile||0);
  }
  function isSeries(m,el){
    if(m.media_type==='movie')return false;
    if(m.media_type==='tv'||m.number_of_seasons||m.first_air_date||m.original_name&&!m.original_title||m.name&&!m.title)return true;
    if(m.media_type==='movie'||m.release_date||m.original_title||m.title)return false;
    return Number(el.episode)>0;
  }
  function normalize(s){
    return String(s||'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9\u00c0-\u024f\u0400-\u052f\u3040-\u9fff]+/g,' ').trim();
  }
  function metadata(el,m){
    m=m||{};
    var names=[m.title,m.original_title,m.name,m.original_name,el.first_title].map(normalize).filter(Boolean);
    var year=String(m.release_date||m.first_air_date||m.year||'').slice(0,4);
    return {names:names,year:/^\d{4}$/.test(year)?year:'',profile:profileOf(el),tv:isSeries(m,el)};
  }
  function bindMovie(id,el,m,token){
    var meta=metadata(el,m),r=track(id,el.timeline,true);
    if(meta.tv||!meta.names.length)return;
    if(!r.meta||meta.year||!r.meta.year){
      r.meta=meta;saveRecord(r);
    }
    if(token&&token===listToken&&listTitles.indexOf(id)<0)listTitles.push(id);
    // Migrate a 0.2.14 bookmark only when this file's own timeline matches.
    if(!r.sec&&el.timeline&&el.timeline.hash){
      var legacy=marks.filter(function(a){
        if(!a.sec||a.meta||a.hash!==el.timeline.hash)return false;
        try{
          var k=JSON.parse(a.key),now=JSON.parse(id);
          return k[k.length-1]===meta.profile&&(k[0]==='timeline'||k[0]===now[0]);
        }catch(ignore){return false;}
      })[0];
      if(legacy)remember(r,legacy.hash,legacy.sec,legacy.duration,legacy.source);
    }
  }
  function alternate(r){
    var m=r.meta;
    if(!m||m.tv)return null;
    for(var i=0;i<marks.length;i++){
      var a=marks[i],b=a.meta;
      if(!a.sec||a===r||!b||b.tv||b.profile!==m.profile)continue;
      if(m.year&&b.year){if(m.year!==b.year)continue;}
      else if(listTitles.indexOf(a.key)<0||listTitles.indexOf(r.key)<0)continue;
      if(m.names.some(function(n){return b.names.indexOf(n)>=0;}))return a;
    }
  }
  function identity(el,m){
    m=m||{};
    var tv=isSeries(m,el);
    var ep=Number(el.episode),season=Number(el.season);
    var label=String(m.title||m.name||el.first_title||'').trim().toLowerCase();
    var year=String(m.release_date||m.first_air_date||m.year||'').slice(0,4);
    var code=m.id?String(m.source||'')+'#'+m.id:label?'title:'+label+'|'+year:'';
    var profile=profileOf(el);
    if(!code||tv&&!(ep>0&&season>=0&&el.season!=null)){
      if(el.timeline&&el.timeline.hash)return JSON.stringify(['timeline',el.timeline.hash,profile]);
      return JSON.stringify(['file',hashOf(el,linkOf(el)),el.id,profile]);
    }
    return JSON.stringify([code,tv?'tv':'movie',tv?season:0,tv?ep:0,profile]);
  }
  function same(x,key){
    if(!x||!key)return false;
    if(x.key===key)return true;
    try{
      var old=JSON.parse(x.key);
      return old.length===6&&JSON.stringify([old[0]+'#'+old[1]].concat(old.slice(2)))===key;
    }catch(ignore){return false;}
  }
  function currentMovie(e){
    if(e.params&&e.params.movie)return e.params.movie;
    try{var a=L.Activity.active();return a.movie||a.card||null;}catch(ignore){return null;}
  }
  function persistLaunch(x){
    lastLaunch=x;
    try{root.localStorage.setItem(markKey,JSON.stringify(x));}catch(ignore){}
  }
  function recent(){
    var x=lastLaunch;
    try{if(!x)x=JSON.parse(root.localStorage.getItem(markKey));}catch(ignore){}
    return x&&Date.now()>=x.at&&Date.now()-x.at<86400000?x:null;
  }
  function currentQuery(){
    try{return new root.URL(root.location.href).searchParams.get('position');}catch(ignore){return null;}
  }
  // Piece offsets approximate file reads, not presentation timestamps.
  function cachePoint(c,x){
    if(!c||!c.Hash)return {error:'Кеш недоступен'};
    if(String(c.Hash).toLowerCase()!==x.torrent)return {error:'Другая раздача'};
    var t=c.Torrent||{},files=t.file_stats||[],file=files.filter(function(f){return +f.id===x.file;})[0];
    var size=Number(file&&file.length||x.bytes),unit=Number(c.PiecesLength),count=Number(c.PiecesCount);
    var total=Number(t.torrent_size||count*unit);
    if(!(size>0&&unit>0&&count>0&&total>=size&&Math.ceil(total/unit)===count))
      return {error:'Нет размера файла'};
    // File IDs are sorted by name, not by torrent offset. Ignore tiny sidecars only.
    if(size/total<0.995)return {error:'Несколько файлов в раздаче'};
    var active=(c.Readers||[]).map(function(r){return Number(r.Reader);})
      .filter(function(n){return n>1&&n<count-2;});
    if(active.length>1)return {error:'Несколько точек чтения'};
    var point=active[0],source='Чтение TorrServer';
    if(!point){
      var keys=Object.keys(c.Pieces||{}).filter(function(k){
        var p=c.Pieces[k];return p&&p.Completed===true&&+k>=0&&+k<count;
      }).map(Number).sort(function(a,b){return a-b;});
      var runs=[];
      keys.forEach(function(k){
        var last=runs[runs.length-1];
        if(last&&k===last.end+1)last.end=k;else runs.push({start:k,end:k});
      });
      // The header, tail and scattered seek probes are not reliable marks.
      runs=runs.filter(function(r){return r.start>1&&r.end<count-2&&r.end-r.start>=2;});
      if(runs.length!==1)return {error:runs.length?'Несколько участков кеша':'Нет отдельного участка кеша'};
      point=runs[0].start;source='Начало участка кеша';
    }
    var frac=(point*unit-(total-size))/size;
    return frac>0.01&&frac<0.99?{frac:frac,source:source}:{error:'Только начало или конец файла'};
  }
  function endpointId(){
    var s=base(),v=0;
    for(var i=0;i<s.length;i++)v=(v*31+s.charCodeAt(i))|0;
    return v;
  }
  var pending=null;
  function snapshot(x,cb){
    function done(){if(cb)cb();}
    if(!x||!x.torrent||x.server!==endpointId()||!base()||x.exact>0||x.point&&x.point.frac)return done();
    if(pending&&pending.at===x.at){pending.wait.push(done);return;}
    var host=base(),task=pending={at:x.at,wait:[done]};
    req(host,'/cache',{action:'get',hash:x.torrent},function(raw,e){
      if(pending===task)pending=null;
      var cur=recent();
      if(cur&&cur.at===x.at&&cur.torrent===x.torrent&&cur.file===x.file&&host===base()){
        try{cur.point=e?{error:'Нет ответа кеша'+(/HTTP [0-9]+/.test(e)?' '+e.match(/HTTP [0-9]+/)[0]:'')}:cachePoint(raw,cur);}
        catch(ignore){cur.point={error:'Формат кеша не распознан'};}
        persistLaunch(cur);
      }
      task.wait.forEach(function(f){f();});
    });
  }
  function durationOf(hash,id){
    var meta=cached(base()+'|'+hash+'|'+id);
    return Number(meta&&meta.format&&meta.format.duration)||0;
  }
  function markLaunch(el,key,sec,hash,id){
    var t=el.timeline||{};
    persistLaunch(key?{key:key,hash:t.hash,at:Date.now(),start:sec||0,
      server:endpointId(),torrent:hash,file:id,bytes:Number(el.length)||0,duration:durationOf(hash,id)||Number(t.duration)||0,before:savedTime(el,''),prevQuery:currentQuery()}:null);
  }
  // Some wrappers expose x-success to the web view, others handle it natively.
  var resumeRows=[];
  function updateRows(){resumeRows.slice().forEach(function(f){f();});}
  function returned(){
    var x=recent();if(!x||!x.torrent)return;
    if(!x.back)x.back=Date.now();
    try{
      var p=new root.URL(root.location.href).searchParams;
      var src=new root.URL(p.get('lastPlayedUrl')),v=p.get('position');
      if(src.searchParams.get('link')===x.torrent&&Number(src.searchParams.get('index'))===x.file&&
        v&&/^[0-9]+([.][0-9]+)?$/.test(v)&&Number(v)<86400&&x.prevQuery!==v){if(x.exact!==Math.floor(Number(v)))x.recorded=false;x.exact=Math.floor(Number(v));}
    }catch(ignore){}
    capture(x);persistLaunch(x);
    updateRows();
    if(Date.now()-x.at>1500)snapshot(x,updateRows);
  }
  function watchReturn(){
    if(!root.addEventListener)return;
    root.addEventListener('pageshow',returned);
    root.addEventListener('focus',returned);
    if(root.document&&root.document.addEventListener)root.document.addEventListener('visibilitychange',function(){
      if(!root.document.hidden)returned();
    });
    returned();
  }
  function finished(h){try{return !!(h&&L.Timeline&&Number(L.Timeline.view(h).percent)>=100);}catch(ignore){return false;}}
  function resumeChoices(el,key){
    var x=recent(),out=[],sec=savedTime(el,key);
    if(!x)out.reason='Нет записи запуска';
    else if(!same(x,key)){
      out.reason='Другая карточка · нет времени';
      try{
        var k=JSON.parse(x.key),cur=JSON.parse(key);
        if(k[k.length-1]!==cur[cur.length-1])out.reason='Другой профиль';
        else if(cur[1]==='tv')out.reason='Другая серия или карточка';
        else if(!record(x.key).sec)out.reason='Другая карточка · время не получено';
      }catch(ignore){}
    }
    else if(x.server!==endpointId())out.reason='Адрес сервера изменился';
    else if(!x.point)out.reason=pending?'Кеш ещё загружается':'Нет данных кеша';
    if(!same(x,key))x=null;
    var t=el.timeline||{},r=track(key,t,true);
    var duration=durationOf(hashOf(el,linkOf(el)),Number(el.id))||Number(t.duration);
    var mismatch=r.duration&&duration&&Math.abs(r.duration-duration)>Math.max(90,r.duration*.02);
    if(r.sec&&(!duration||r.sec<duration-2)){
      out.push({title:'Продолжить с '+stamp(r.sec),subtitle:mismatch?'Версии разной длины · проверь сцену':r.source+(r.hash&&r.hash===t.hash?' · эта раздача':' · сохранённое время'),sec:r.sec});
    }
    if(sec&&(!out.length||sec!==r.sec))out.push({title:'Продолжить с '+stamp(sec),subtitle:'Lampa · эта раздача',saveSource:'Lampa',sec:sec});
    var alt=alternate(r);
    if(alt&&alt.sec!==sec&&alt.sec!==r.sec&&(!duration||alt.sec<duration-2)){
      out.push({title:'Продолжить с '+stamp(alt.sec),subtitle:duration&&alt.duration&&Math.abs(duration-alt.duration)>Math.max(90,duration*.02)?'Другая версия · проверь сцену':'Другая раздача · '+alt.source,saveSource:alt.source,sec:alt.sec});
    }
    if(x&&!(x.exact>0)&&x.point){
      var d=x.duration||durationOf(x.torrent,x.file);
      var other=durationOf(hashOf(el,linkOf(el)),Number(el.id))||Number((el.timeline||{}).duration);
      var estimate=Math.floor(x.point.frac*(d||other));
      if(x.point.error)out.reason=x.point.error;
      else if(d&&other&&Math.abs(d-other)>Math.max(90,d*.02))out.reason='Разная длительность версий';
      else if(estimate>0&&estimate<86400&&estimate!==sec&&estimate!==r.sec){
        out.push({title:'Примерно с '+stamp(estimate),subtitle:x.point.source+' · возможна погрешность',sec:estimate});
      }else if(!estimate)out.reason='Нет длительности фильма';
      else if(!sec)out.reason='Позиция вне фильма';
    }
    out.push({title:'С начала',sec:0},{title:'Указать минуту',manual:true});
    return out;
  }
  function stamp(sec){
    function pad(n){return n<10?'0'+n:String(n);}
    return Math.floor(sec/3600)+':'+pad(Math.floor(sec/60)%60)+':'+pad(sec%60);
  }
    function read(t){
      if(!t)return 0;
      var n=Math.floor(Number(t.time));
      if(!(n>0&&n<86400)||Number(t.percent)>=100&&!(Number(t.duration)>n+10)||Number(t.duration)>0&&n>=Number(t.duration)-2)return 0;
      return n;
    }
    function lookup(hash){
      try{return hash&&L.Timeline&&L.Timeline.view?L.Timeline.view(hash):null;}catch(ignore){return null;}
    }
  var marks=[],marksKey='lqc.movies.v1';
  try{
    var loaded=JSON.parse(root.localStorage.getItem(marksKey));
    if(Array.isArray(loaded))marks=loaded.filter(function(a){return a&&typeof a.key==='string'&&Array.isArray(a.files);}).slice(0,150);
  }catch(ignore){}
  function record(key){
    for(var i=0;i<marks.length;i++)if(marks[i].key===key)return marks[i];
    return {key:key,files:[]};
  }
  function saveRecord(r){
    var i=marks.indexOf(r);
    if(i>=0)marks.splice(i,1);
    marks.unshift(r);marks=marks.slice(0,150);
    try{root.localStorage.setItem(marksKey,JSON.stringify(marks));}catch(ignore){}
  }
  function remember(r,h,n,d,source){
    if(!(n>0&&n<86400)||d>0&&n>=d-2)return;
    r.sec=Math.floor(n);r.hash=h;r.duration=d||0;r.source=source;
    saveRecord(r);
  }
  function track(key,t,refresh){
    var r=record(key),h=t&&t.hash,found=false;
    function observe(f,own){
      var view=lookup(f.h),n=read(view)||read(own),d=Number((view||{}).duration)||Number((own||{}).duration)||0;
      if(n&&n!==f.n){
        var changed=f.n!=null;
        f.n=n;
        if(!r.sec||changed)remember(r,f.h,n,d,'Lampa');
        else saveRecord(r);
      }
    }
    r.files.slice().forEach(function(f){
      if(f.h===h)found=true;
      if(refresh||f.h===h)observe(f,f.h===h?t:null);
    });
    if(h&&!found){
      var f={h:h};
      r.files.unshift(f);r.files=r.files.slice(0,8);
      observe(f,t);
      if(f.n==null)f.n=0;
      saveRecord(r);
    }
    if(!h&&!r.sec&&read(t))remember(r,null,read(t),Number(t.duration),'Lampa');
    return r;
  }
  function capture(x){
    if(!x||!x.key)return;
    var r=track(x.key,{hash:x.hash},false);
    if(x.exact>0&&!x.recorded){
      remember(r,x.hash,x.exact,x.duration,'Infuse');x.recorded=true;
    }
  }
  function savedTime(el,key){
    var t=el.timeline;
    return read(lookup(t&&t.hash))||read(t);
  }
  function chooseTime(play,level,offset){
    var step=[3600,600,60][level],count=[24,6,10][level],items=[];
    for(var i=0;i<count;i++){
      var sec=offset+i*step;
      items.push({title:stamp(sec)+(level<2?' – '+stamp(sec+step-1):''),sec:sec});
    }
    L.Select.show({title:['Выбери час','Выбери интервал','Продолжить с минуты'][level],items:items,nomark:true,
      onBack:function(){L.Controller.toggle('modal');},
      onSelect:function(a){
        L.Controller.toggle('modal');
        if(level===2)play(a.sec);
        else root.setTimeout(function(){chooseTime(play,level+1,a.sec);},0);
      }});
  }
  function openInfuse(el,host,key,seconds){
    function warn(t){if(L.Noty&&L.Noty.show)L.Noty.show(t);}
    try{
      if(!host||host!==base())return warn('Проверь TorrServer и заново открой раздачу');
      if(el.locked)return warn('Для защищённого файла используй обычный запуск');
      var server=new root.URL(host);
      if(!/^https?:$/.test(server.protocol)||server.username||server.password||server.search||server.hash)
        return warn('Проверь адрес TorrServer. Пароль в ссылке не поддерживается');
      var hash=hashOf(el,linkOf(el)),id=Number(el.id);
      if(!hash||!isFinite(id)||id<1||id%1||id>2147483647)return warn('Не удалось определить видеофайл');
      var name=String(el.path||el.filename||el.name||'').split(/[\\/]/).pop();
      if(!name||name==='.'||name==='..')name='video-'+id;
      // Use the original file stream (all embedded tracks), never preload or GST.
      var stream=server.href.replace(/\/+$/,'')+'/stream/'+encodeURIComponent(name)+'?link='+hash+'&index='+id+'&play';
      var url='infuse://x-callback-url/play?url='+encodeURIComponent(stream)+'&filename='+encodeURIComponent(name);
      if(seconds!=null)url+='&position='+Math.max(0,Math.floor(seconds));
      var client=field('apple_tv_client')||'lampa';
      if(client==='luxo'||client==='lampa'){
        url+='&x-success='+encodeURIComponent(client+'://infuseDidFinish')+'&x-error='+encodeURIComponent(client+'://infuseDidFail');
      }
      var old=recent();
      capture(old);track(key,el.timeline,true);
      markLaunch(el,key,seconds,hash,id);
      try{
        root.location.assign(url);
        // A suspended web view can resume timers without a focus or pageshow event.
        var launch=lastLaunch;
        if(launch&&root.setTimeout)root.setTimeout(function(){
          if(launch===lastLaunch&&Date.now()-launch.at>5000&&!(root.document&&root.document.hidden))returned();
        },1200);
        return true;
      }catch(failed){persistLaunch(old);throw failed;}
    }catch(e){warn('Не удалось открыть Infuse. Проверь приложение и адрес TorrServer');}
  }
    function parseClip(a){
      var v=new root.DataView(a.buffer,a.byteOffset,a.byteLength),map={};
      if(a.length<40||v.getUint32(0)!==0x48444d56)return null;
      var p=v.getUint32(12);
      if(p<40||p+6>a.length)return null;
      var end=p+4+v.getUint32(p),groups=a[p+5];p+=6;
      if(end>a.length||p>end)return null;
      for(var i=0;i<groups;i++){
        if(p+8>end)return null;
        var count=a[p+6];p+=8;
        for(var j=0;j<count;j++){
          if(p+3>end)return null;
          var pid=v.getUint16(p),len=a[p+2];p+=3;
          if(!len||p+len>end)return null;
          if(len>=5&&[3,4,128,129,130,131,132,133,134,161,162].indexOf(a[p])>=0){
            var lang=String.fromCharCode(a[p+2],a[p+3],a[p+4]).toLowerCase();
            if(/^[a-z]{3}$/.test(lang)&&lang!=='und'&&lang!=='mul'){
              map[pid]=pid in map&&map[pid]!==lang?'':lang;
            }
          }
          p+=len;
        }
      }
      return map;
    }
    function clipFile(files,index){
      function path(f){return String(f.path||f.name||'').replace(/\\/g,'/').toLowerCase();}
      var item=files.filter(function(f){return +f.id===index;})[0];
      if(!item)return null;
      var m=path(item).match(/^(.*\/|)stream\/(\d{5})\.m2ts$/);
      if(!m)return null;
      var target=m[1]+'clipinf/'+m[2]+'.clpi';
      var candidates=files.filter(function(f){return path(f)===target;});
      return candidates.length===1?candidates[0]:null;
    }
  function loadClip(host,hash,index,cb){
        var complete=false,reader,timer,clipBytes=0,clipLang={},key=host+'|clpi|'+hash+'|'+index;
        var hit=cached(key);
        if(hit){cb(hit,'',0);return function(){};}
        function done(note){
          if(complete)return;
          complete=true;root.clearTimeout(timer);
          if(reader){if(reader.readyState!==4)reader.abort();}
          if(Object.keys(clipLang).length)save(key,clipLang);
          cb(clipLang,note,clipBytes);
        }
        timer=root.setTimeout(function(){done('CLPI · время ожидания истекло');},8500);
        req(host,'/torrents',{action:'get',hash:hash},function(raw,e){
          if(complete)return;
          try{
            var files=raw&&(raw.torrent||raw).file_stats;
            if(e||!Array.isArray(files))return done('CLPI · нет списка файлов');
            var f=clipFile(files,index);
            if(!f)return done('CLPI · нет парного файла в списке');
            var id=Number(f.id),len=Math.min(Number(f.length),131072);
            if(!(id>0&&id%1===0&&len>=40&&len%1===0)||base()!==host)return done('CLPI · файл недоступен');
            var r=reader=new root.XMLHttpRequest();
            r.open('GET',host.replace(/\/+$/,'')+'/stream/'+encodeURIComponent(String(f.path||f.name).split(/[\\/]/).pop())+'?link='+hash+'&index='+id+'&play',true);
            r.responseType='arraybuffer';
            r.setRequestHeader('Range','bytes=0-'+(len-1));
            var token=auth();if(token)r.setRequestHeader('Authorization',token);
            r.onreadystatechange=function(){if(r.readyState===2&&r.status&&r.status!==206&&!(r.status===200&&len===Number(f.length)))done('CLPI · HTTP '+r.status);};
            r.onprogress=function(ev){if(ev.loaded>len)done('CLPI · превышен размер');};
            r.onerror=function(){done('CLPI · нет доступа');};
            r.onload=function(){
              if(complete)return;
              if(!r.response||r.response.byteLength!==len)return done('CLPI · размер не совпал');
              clipBytes=len;
              var result=parseClip(new root.Uint8Array(r.response));
              if(!result)return done('CLPI · структура не распознана');
              clipLang=result;
              done('CLPI · нет языка для этих потоков');
            };
            r.send();
          }catch(ignore){done('CLPI · ошибка чтения');}
        });
        return function(){done('CLPI · остановлено');};
  }
  var pendingClips=[],generation=0;
  function stopAuto(){
    generation++;
    pendingClips.splice(0).forEach(function(task){task.stop();});
  }
  function pidOf(x){
    var id=String(x==null?'':x).trim();
    if(!/^(?:0x[0-9a-f]{1,4}|[0-9]{1,5})$/i.test(id))return 0;
    return +id>0&&+id<8191?+id:0;
  }
  function mergeClip(m,map,note){
    var changed=0;
    m.streams.forEach(function(s){
      if(!s||s.codec_type!=='audio')return;
      var code=map[pidOf(s.id)];
      if(!code)return;
      var t=s.tags||{},lang=String(t.language||t.LANGUAGE||'').trim();
      if(lang&&!/^(und|unknown|unspecified|n\/a|reserved)$/i.test(lang))return;
      s.tags=Object.assign({},t,{language:code});
      if('LANGUAGE' in t)s.tags.LANGUAGE=code;
      s.lqcClip=true;changed++;
    });
    m.lqcNote=changed?'':note||'CLPI · нет совпадения ID';
    return changed;
  }
  function autoClip(j,m,r){
    var el=j.el,idx=Number(el.id);
    if(!r.unknown||el.locked||!root.XMLHttpRequest||!root.DataView||!root.Uint8Array||
      !/\.m2ts$/i.test(el.path||el.filename||'')||j.generation!==generation)return;
    try{
      var host=new root.URL(j.host);
      if(!/^https?:$/.test(host.protocol)||host.username||host.password||host.search||host.hash)return;
    }catch(ignore){return;}
    if(!m.streams.some(function(s){return s&&s.codec_type==='audio'&&pidOf(s.id);})){
      m.lqcNote='FFprobe не передал ID звука · нажми «Проверить MediaInfo»';
      detail(j.panel,C.analyze(m,title(el)),'');return;
    }
    var gen=generation,task={stop:function(){}};
    pendingClips.push(task);
    task.stop=loadClip(j.host,j.hash,idx,function(map,note){
      var i=pendingClips.indexOf(task);if(i>=0)pendingClips.splice(i,1);
      if(gen!==generation||!alive(j))return;
      mergeClip(m,map,note);
      save(j.host+'|'+j.hash+'|'+idx,m);
      var release=cached(j.key);
      if(release&&release.hash===j.hash&&Number(release.id)===idx)release.m=m;
      detail(j.panel,C.analyze(m,title(el)),'');
    });
  }
  // On-demand test. Keep playback and FFprobe independent from the optional module.
  var miJob=null,miURL='https://cdn.jsdelivr.net/npm/mediainfo.js@0.3.5/dist/';
  function stopMI(){
    if(miJob)miJob.cancel();
  }
  function testMI(el,host,button,panel){
    if(miJob){var again=miJob.button===button;stopMI();if(again)return;}
    if(!root.Promise||!root.WebAssembly||!root.Uint8Array){
      return reportMenu('MediaInfo · недоступно',[{title:'Luxo не поддерживает WebAssembly или Promise'}],button);
    }
    var stage='',job=miJob={button:button,cancel:cancel},engine,xhr,timer,script,bytes=0,reads=0,rows=[];
    var hash=hashOf(el,linkOf(el)),index=Number(el.id),size=Number(el.length||el.size_bytes),url;
    var P=root.Promise;
    function check(){if(miJob!==job)throw Error('cancel');}
    function cancel(){
      if(miJob!==job)return;
      miJob=null;root.clearTimeout(timer);if(job.stopClip)job.stopClip();
      if(xhr)xhr.abort();
      if(script&&script.parentNode)script.parentNode.removeChild(script);
      button.text('Проверить MediaInfo  ›');
    }
    function finish(ok,msg){
      if(miJob!==job)return;
      cancel();
      if(reads){
        var info=Math.ceil(bytes/1024)+' КиБ видео · запросов '+reads+(clipBytes?' · CLPI '+Math.ceil(clipBytes/1024)+' КиБ':'');
        rows=rows.filter(function(r){return !/^(Luxo|TorrServer) ·/.test(r.title);});
        if(!ok)rows.unshift({title:reason||msg,subtitle:info});
        else rows.push({title:info,subtitle:reason||'Язык по метаданным, речь не проверялась'});
      }else if(!ok)rows.unshift({title:stage,subtitle:msg||'Проверка не завершена'});
      reportMenu(ok?(reason?'MediaInfo · частично':'MediaInfo · работает'):'MediaInfo · диагностика',rows,button);
    }
    function step(n,label){check();stage=label;button.text('MediaInfo '+n+'/4 · '+label+' · отменить');}
    function fail(msg){reason=msg;throw new Error(msg);}
    function factory(){var m=root.MediaInfo;return m&&(m.mediaInfoFactory||m.default||(typeof m==='function'&&m));}
    function load(){
      if(factory())return P.resolve();
      return new P(function(resolve,reject){
        script=root.document.createElement('script');
        script.onload=function(){resolve();};
        script.onerror=function(){reject({diagnostic:'Библиотека не загрузилась с jsDelivr'});};
        script.src=miURL+'umd/index.min.js';script.referrerPolicy='no-referrer';
        root.document.head.appendChild(script);
      });
    }
    // One second of silence, PCM mono, 8 kHz.
    function sample(){
      var a=new root.Uint8Array(16044),v=new root.DataView(a.buffer);
      function ascii(p,s){for(var i=0;i<s.length;i++)a[p+i]=s.charCodeAt(i);}
      ascii(0,'RIFF');v.setUint32(4,a.length-8,true);ascii(8,'WAVEfmt ');
      v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
      v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);
      v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,a.length-44,true);
      return engine.analyzeData(a.length,function(n,o){check();return a.subarray(o,o+n);});
    }
    var reason='',began=0,seen={};
    function stopRead(msg){
      reason=msg;
      if(!bytes)fail(msg);
      return new root.Uint8Array(0);
    }
    function bounded(n,o){
      check();
      if(o===size&&n===0)return new root.Uint8Array(0);
      if(!(n>0&&n<=262144&&o>=0&&o<size&&o%1===0))return stopRead('Недопустимый диапазон');
      if(reads>=20||bytes+Math.min(n,size-o)>4194304)return stopRead('Лимит фрагментов достигнут');
      if(Date.now()-began>21000)return stopRead('Лимит времени чтения');
      if(seen[o]>=2)return stopRead('Повторное чтение одного участка');
      seen[o]=(seen[o]||0)+1;
      return read(n,o).then(function(a){
        check();

        return a;
      },function(e){
        check();return stopRead(e&&e.diagnostic||'Ошибка запроса фрагмента');
      });
    }
    function read(n,o){
      check();
      if(!(n>0&&n<=262144&&o>=0&&o<size&&o%1===0))fail('Недопустимый диапазон');
      var len=Math.min(n,size-o);
      if(bytes+len>4194304||reads>=20)fail('Достигнут лимит теста · 4 МиБ или 20 запросов');
      reads++;
      return new P(function(resolve,reject){
        var r=xhr=new root.XMLHttpRequest(),done=false;
        function error(msg){if(done)return;done=true;if(xhr===r)xhr=null;reject({diagnostic:msg});r.abort();}
        r.open('GET',url,true);r.responseType='arraybuffer';r.timeout=9500;
        r.setRequestHeader('Range','bytes='+o+'-'+(o+len-1));
        var token=auth();if(token)r.setRequestHeader('Authorization',token);
        r.onreadystatechange=function(){
          if(r.readyState===2&&r.status&&r.status!==206)error('HTTP '+r.status+(r.status===200?' · сервер не вернул фрагмент':''));
        };
        r.onprogress=function(e){if(e.loaded>len)error('Ответ больше запроса');};
        r.onerror=function(){error('Нет доступа к потоку · сеть или ограничения Luxo');};
        r.onabort=function(){if(!done)reject({diagnostic:'Остановлено'});};
        r.ontimeout=function(){error('Сервер не ответил за 9,5 с');};
        r.onload=function(){
          if(done)return;
          if(r.status!==206||!r.response||r.response.byteLength!==len)return error('Неверный размер фрагмента или HTTP '+r.status);
          var range=r.getResponseHeader('Content-Range');
          if(range&&range.split('/')[0]!=='bytes '+o+'-'+(o+len-1))return error('Сервер вернул другое смещение');
          done=true;bytes+=len;xhr=null;
          if(reads===1)rows.push({title:'TorrServer · чтение фрагментов работает'});
          resolve(new root.Uint8Array(r.response));
        };
        r.send();
      });
    }
    function tracks(data){return data&&data.media&&data.media.track||[];}
    // Blu-ray ProgramInfo. Bind audio language to a PID only within this clip.
    var clipLang={},clipNote='',clipBytes=0;
    function checkClip(data){
      check();
      if(!/\.m2ts$/i.test(el.path||el.filename||'')||!tracks(data).some(function(t){
        return t['@type']==='Audio'&&(!t.Language||t.Language==='und');
      }))return data;
      stage='Проверка CLPI';button.text('MediaInfo · язык Blu-ray · отменить');
      root.clearTimeout(timer);
      return new P(function(resolve){
        job.stopClip=loadClip(host,hash,index,function(map,note,len){
          clipLang=map;clipBytes=len;clipNote=note||'CLPI · нет совпадения ID';resolve(data);
        });
      });
    }
    function show(data){
      check();var count=0;
      var meta=cached(host+'|'+hash+'|'+index),total=Number(meta&&meta.format&&meta.format.bit_rate);
      if(total>0)rows.push({title:'Весь файл · '+(total/1e6).toFixed(2).replace('.',',')+' Мбит/с',subtitle:'Видео, звук и служебные данные · FFprobe'});
      tracks(data).forEach(function(t){
        var kind=t['@type'];if(kind!=='Video'&&kind!=='Audio')return;
        count++;
        var bits=Number(t.BitRate),video=kind==='Video';
        var code=clipLang[pidOf(t.ID)],lang=t.Language;
        if(!video&&code&&(!lang||lang==='und')){
          lang=({rus:'Русский',eng:'Английский',ukr:'Украинский'})[code]||code;
          lang+=' (CLPI)';clipNote='';
        }
        var composite=/MLP|TrueHD/i.test(t.Format)&&/AC-3/i.test(t.Format_AdditionalFeatures||'');
        if(composite)bits=0;
        var line=[t.Format,t.Format_AdditionalFeatures,video?t.HDR_Format:lang||'язык неизвестен',
          bits>0?(video?(bits/1e6).toFixed(2)+' Мбит/с':Math.round(bits/1000)+' Кбит/с'):'битрейт неизвестен'].filter(Boolean).join(' · ');
        rows.push({title:(video?'Видео':'Звук')+(t.ID?' · ID '+t.ID:''),subtitle:line});
      });
      if(meta&&Object.keys(clipLang).length&&mergeClip(meta,clipLang,''))detail(panel,C.analyze(meta,title(el)),'');
      if(!count)fail(reason||'Потоки не распознаны');
      if(clipNote)rows.unshift({title:clipNote,subtitle:'Язык по номеру дорожки не определяется'});

      finish(true);
    }
    timer=root.setTimeout(function(){finish(false,'Время проверки истекло');},35000);
    step(1,'Загрузка');
    P.resolve().then(function(){check();return load();}).then(function(){
      check();var f=factory();if(!f)fail('Не найдена функция MediaInfo');
      step(2,'WebAssembly');
      return f({format:'object',chunkSize:262144,locateFile:function(){return miURL+'MediaInfoModule.wasm';}});
    }).then(function(mi){
      engine=mi;step(3,'Тест в памяти');return sample();
    }).then(function(data){
      check();if(!tracks(data).some(function(t){return t['@type']==='Audio'&&t.Format==='PCM';}))fail('Тестовый WAV не распознан');
      rows.push({title:'Luxo · MediaInfo работает',subtitle:'WebAssembly и чтение WAV проверены'});
      step(4,'Чтение фильма');
      if(!hash||!(index>0&&index%1===0)||!(size>0&&size%1===0&&size<=9007199254740991))fail('Нет размера или идентификатора файла');
      var u=new root.URL(host);
      if(host!==base()||el.locked||!/^https?:$/.test(u.protocol)||u.username||u.password||u.search||u.hash)fail('Проверь адрес и доступ к файлу');
      url=u.href.replace(/\/+$/,'')+'/stream/'+encodeURIComponent(String(el.path||el.filename||'video').split(/[\\/]/).pop())+'?link='+hash+'&index='+index+'&play';
      began=Date.now();return engine.analyzeData(size,bounded);
    }).then(checkClip).then(show).catch(function(e){var kind=e&&e.name||'Error';
      if(!/^(?:Error|TypeError|RangeError|SyntaxError|RuntimeError|CompileError|SecurityError|NetworkError)$/.test(kind))kind='Error';
      var why=/memory|alloc/i.test(String(e&&e.message))?'нехватка памяти':/json/i.test(String(e&&e.message))?'ответ MediaInfo не разобран':'сбой анализатора';
      finish(false,reason||e&&e.diagnostic||kind+' · '+why);}).then(function(){if(engine)try{engine.close();}catch(ignore){}});
  }
  // Manual only. Never forward the server URL, credentials or hash to the tracker.
  var trackerJob=null, releasePages={};
  function trackerId(link){
    var m=String(link||'').match(/^(?:https?:\/\/(?:[a-z0-9-]+\.)?rutor\.(?:info|is|org))?\/torrent\/([1-9]\d{0,9})(?:[/?#]|$)/i);
    return m?m[1]:'';
  }
  function stopTracker(){
    var job=trackerJob;
    if(!job)return;
    trackerJob=null;
    root.clearTimeout(job.timer);
    if(job.controller)try{job.controller.abort();}catch(ignore){}
    if(job.x)try{job.x.abort();}catch(ignore){}
    job.button.text('Диагностика трекера  ›');
  }
  function trackerTest(el,movie,host,button,panel){
    var h=hashOf(el,linkOf(el)),size=Number(el.length||el.size_bytes),start=epoch;
    var job=trackerJob={button:button},rows=[],id=trackerId(el.Link||el.link)||releasePages[h]||'';
    var q=String(movie.original_title||movie.original_name||movie.title||movie.name||'').trim().slice(0,120);
    function active(){return trackerJob===job&&epoch===start&&host===base()&&mode==='file'&&$.contains(root.document,panel[0]);}
    function row(title,subtitle){rows.push({title:title,subtitle:subtitle||''});}
    function finish(){
      if(trackerJob!==job)return;
      var ok=active();stopTracker();
      if(ok)reportMenu('Диагностика трекера',rows,button);
    }
    function readPage(){
      var example=!id&&size===57503668416;
      if(example)id='1026424';
      if(!id){row('Rutor · нет адреса страницы','Для контрольного теста открой «Миссия: Красный» 53,55 ГБ');return finish();}
      button.text('Rutor · чтение страницы · отменить');
      var hosts=['rutor.info','rutor.is'],errors=[],probes=[];
      function accessTest(){
        if(!active())return finish();
        if(!probes.length||typeof root.fetch!=='function'){
          row('Rutor · страница недоступна',errors.join(' · '));
          if(probes.length)row('Luxo · fetch недоступен');
          return finish();
        }
        button.text('Rutor · проверка связи · отменить');
        var left=probes.length,results=[];
        function result(p,msg){
          if(!active())return;
          results.push(p.domain+' · '+msg);
          if(--left===0){
            row('Rutor · отчёт не прочитан',errors.join(' · '));
            results.forEach(function(a){row(a);});
            row('Проверка связи','Закрытый ответ может быть страницей ошибки. Оценки не изменены.');
            finish();
          }
        }
        if(root.AbortController)job.controller=new root.AbortController();
        probes.forEach(function(p){
          function get(mode){
            var opts={mode:mode,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'};
            if(job.controller)opts.signal=job.controller.signal;
            return root.fetch(p.url,opts);
          }
          function check(){
            if(!active())return;
            try{
              get('no-cors').then(function(r){
                result(p,r.type==='opaque'?'ответ закрыт, возможен CORS':'ответ получен, статус '+Number(r.status));
              },function(){result(p,'нет ответа даже без чтения');});
            }catch(e){result(p,'тест связи недоступен');}
          }
          try{
            get('cors').then(function(r){
              if(!active())return;
              if(!r.ok)return result(p,'HTTP '+Number(r.status));
              if(r.url&&trackerId(r.url)!==id)return result(p,'перенаправление');
              if(Number(r.headers.get('content-length'))>2097152)return result(p,'более 2 МБ');
              return r.text().then(function(t){
                if(!active())return;
                if(t.length>2097152||!/magnet:\?|BDInfo|MediaInfo|id=["']details["']/i.test(t))return result(p,'нет карточки');
                p.read(t);
              });
            }).catch(check);
          }catch(e){check();}
        });
      }
      function attempt(){
        if(!active())return finish();
        if(!hosts.length)return accessTest();
        var domain=hosts.shift(),x,done=false;
        function fail(reason){
          if(done)return;done=true;
          errors.push(domain+' '+reason);
          attempt();
        }
        try{
          x=job.x=new root.XMLHttpRequest();
          var suffix=id==='1026424'?'/missija-krasnyj_red-one-2024-uhd-bdremux-2160p-ot-selezen-4k-hdr-dolby-vision-d-red-head-sound':'';
          var pageUrl='https://'+domain+'/torrent/'+id+suffix;
          x.open('GET',pageUrl,true);
          x.timeout=6000;x.withCredentials=false;
          x.onprogress=function(e){if(e.loaded>2097152){x.abort();fail('более 2 МБ');}};
          x.onerror=function(){if(!done)probes.push({domain:domain,url:pageUrl,read:readReport});fail('сеть или CORS');};
          x.ontimeout=function(){fail('тайм-аут');};
          x.onload=function(){
            if(done||!active())return;
            if(x.status!==200)return fail('HTTP '+Number(x.status));
            var html=String(x.responseText||'');
            if(html.length>2097152)return fail('более 2 МБ');
            if(x.responseURL&&trackerId(x.responseURL)!==id)return fail('перенаправление');
            if(!/magnet:\?|BDInfo|MediaInfo|id=["']details["']/i.test(html))return fail('нет карточки');
            done=true;
            readReport(html,'XHR');
          };
          function readReport(html,via){
            row('Rutor · страница прочитана',domain+' · '+(via||'fetch')+' · '+(example?'контрольная страница':'страница из ссылки'));
            var top=html.split(/Связанные раздачи|id=["'](?:similar|related|comments)["']/i)[0];
            var m=top.match(/href\s*=\s*["']magnet:\?[^"'<>]{0,300}?urn:btih:([a-f0-9]{40}|[a-z2-7]{32})(?=&|["'])/i);
            var ph=m?C.hexHash(m[1]):'';
            row(!ph?'Хеш страницы не найден':ph===h?'Хеш раздачи совпал':'Хеш раздачи отличается',
              ph===h?'Совпадение не подтверждает точность отчёта':'Отчёт не привязан к файлу');
            if(ph&&ph!==h)return finish();
            var plain=top.replace(/<[^>]{0,1000}>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/gi,' ').replace(/\s+/g,' ');
            var bd=/PLAYLIST REPORT/i.test(plain),mi=/MediaInfo|Unique ID|Уникальный идентификатор/i.test(plain);
            var section=plain.split(/PLAYLIST REPORT/i)[1]||'';
            var video=(section.split(/VIDEO\s*:/i)[1]||'').split(/AUDIO\s*:/i)[0];
            var rates=[],re=/(?:HEVC|AVC|VC-1|MPEG-2)\s+Video\s+([\d,]+)\s*kbps\s+(\d{3,4}[pi])/ig,a;
            while((a=re.exec(video))&&rates.length<4)rates.push(a[2]+' · '+Number(a[1].replace(/,/g,''))/1000+' Мбит/с');
            row(bd?'BDInfo · отчёт найден':mi?'MediaInfo · найден текст отчёта':'Отчёт не распознан',rates.length?rates.join(' / '):'Отдельный битрейт не извлечён');
            var file=String(el.path||el.filename||'').split(/[\\/]/).pop().toLowerCase();
            var files=section.split(/FILES\s*:/i)[1]||'',f,rx=/(\d{5}\.m2ts)\s+[\d.:]+\s+[\d.:]+\s+([\d,]+)\s+[\d,]+\s*kbps/ig;
            while((f=rx.exec(files))){
              if(file!==f[1].toLowerCase())continue;
              if(size>0)row(size===Number(f[2].replace(/,/g,''))?'Имя и размер файла совпали':'Размер файла отличается','Оценки не изменены');
              break;
            }
            finish();
          };
          x.send();
        }catch(e){fail('запрос недоступен');}
      }
      attempt();
    }
    if(!h||!host||el.locked){row('Нет доступа или хеша раздачи');return finish();}
    row('Lampa · хеш есть',id?'Есть ссылка Rutor':'Ссылка Rutor не передана');
    job.timer=root.setTimeout(function(){row('Истекло время проверки');finish();},27000);
    if(!q){row('TorrServer · нет названия для поиска');return readPage();}
    button.text('TorrServer · поиск · отменить');
    var ended=false;
    function searched(data,error){
      if(ended||!active())return;
      ended=true;
      if(!Array.isArray(data))row('TorrServer · поиск недоступен',error||'Неизвестный ответ');
      else{
        var match=data.filter(function(t){
          if(!t)return false;
          var a=C.hexHash(t.Hash),b=C.hexHash(t.Magnet);
          return (a||b)===h&&(!b||b===h);
        })[0];
        if(match){
          var found=trackerId(match.Link);
          row('TorrServer · раздача найдена',(found?'Есть ссылка Rutor':match.Link?'Другой формат ссылки':'Ссылка отсутствует')+' · '+(C.hexHash(match.Hash)?'хеш есть':'хеш из magnet'));
          id=found||id;
        }else row('TorrServer · нет совпадения по хешу','Результатов поиска: '+data.length);
      }
      readPage();
    }
    req(host,'/search/?query='+encodeURIComponent(q),null,searched,7000);
  }
  function mountReportActions(panel,item,$,L,reportMenu,el,movie){
  var token=listToken;
  var host=base();
  var controls={},point=null;
  function refresh(){
    var id=identity(el,movie);
    bindMovie(id,el,movie,token);
    var first=resumeChoices(el,id)[0];
    point=first&&first.sec>0?first:null;
    controls.resume.text(point?'Открыть в Infuse с '+(/^Примерно/.test(point.title)?'≈ ':'')+stamp(point.sec):'')
      .css('display',point?'block':'none');
  }
  function show(key){
    var cancel=trackerJob&&trackerJob.button===controls.tracker&&key==='tracker';
    stopTracker();if(cancel)return;
    if(key==='tracker'){stopMI();return trackerTest(el,movie||{},host,controls.tracker,panel);}
    if(key!=='audio'&&key!=='technical')stopAuto();
    if(key==='mi')return testMI(el,host,controls.mi,panel);
    stopMI();
    var id=identity(el,movie);
    if(key==='minute'||key==='infuse'||key==='resume')bindMovie(id,el,movie,token);
    function play(sec,source){
      if(openInfuse(el,host,id,sec)&&sec>0&&source){
        var t=el.timeline||{};
        remember(record(id),t.hash,sec,Number(t.duration),source);
      }
    }
    function manual(sec){play(sec,'Вручную');}
    if(key==='minute')return chooseTime(manual,0,0);
    if(key==='infuse')return play(0);
    if(key==='resume'){
      if(point)return play(point.sec,point.saveSource);
      return;
    }
    var report=panel.data('lqcReport');
    if(!report){if(L.Noty&&typeof L.Noty.show==='function')L.Noty.show('Сведения ещё не получены.');return;}
    if(key==='audio')reportMenu('Аудиодорожки',report.audio.length?report.audio:[{title:'Дорожек не найдено'}],controls.audio);
    else reportMenu('Технические сведения',report.technical,controls.technical);
  }
  function button(label,key){
    var direct=key==='infuse'||key==='resume';
    var btn=$('<div class="selector lqc-report-action'+(direct?' lqc-infuse':'')+'">').css({'padding':'.45em .65em','margin-top':'.35em','border-radius':'.3em','background':'rgba(255,255,255,.10)','line-height':'1.4','font-size':'.9em'}).text(direct?label:label+'  ›');
    btn.on('hover:enter',function(e){if(e&&e.stopPropagation)e.stopPropagation();show(key);});
    return btn;
  }
  controls.infuse=button('Открыть в Infuse','infuse');
  controls.resume=button('','resume');
  controls.audio=button('Все аудиодорожки','audio');
  controls.technical=button('Технические сведения','technical');
  // Insert native selectors as siblings before Lampa.Modal.update binds them.
  panel.after(controls.infuse);
  controls.infuse.after(controls.resume);
  controls.resume.after(controls.audio);
  resumeRows.push(refresh);
  capture(recent());
  refresh();
  controls.refresh=refresh;
  controls.infuse.on('hover:focus.lqcResume',refresh);
  item.on('hover:focus.lqcResume',refresh);
  controls.audio.after(controls.technical);
  controls.mi=button('Проверить MediaInfo','mi');
  controls.technical.after(controls.mi);
  controls.tracker=button('Диагностика трекера','tracker');
  controls.mi.after(controls.tracker);
  panel.data('lqcControls',controls);
  item.data('lqcReportOpen',show);
  return controls;
}
  function applyReport(panel,report){
  panel.data('lqcReport',report);
  var controls=panel.data('lqcControls');
  if(controls&&controls.refresh)controls.refresh();
  if(controls)controls.audio.text('Все аудиодорожки ('+report.audio.length+')  ›');
}
  function detail(panel,r,err){
    panel.empty().append($('<div>').css({'font-weight':'bold','margin-bottom':'.35em'}).text('Quality Check v0.2.22 · FFprobe TorrServer'));
    if(!r){panel.data('lqcReport',null);var ct=panel.data('lqcControls');if(ct)ct.audio.text('Все аудиодорожки  ›');panel.append($('<div>').text(err||'Видео не найдено'));return;}
    var v=r.v;
    function row(t){panel.append($('<div>').text(t));}
    ratingLine(panel,r.vline,r.warnings.length?'#ff8b89':'#eef2f6',r.videoRating);ratingLine(panel,r.aline,r.ru.length?(r.ru[0].codec==='EAC3 Atmos'?'#b3edc2':'#eef2f6'):'#ffd18a',r.audioRating);
    var atmos=r.a.filter(function(a){return / Atmos$/.test(a.codec);});
    if(atmos.length){
      var ruAtmos=atmos.filter(function(a){return a.ru&&!a.comment;}).length;
      var enAtmos=atmos.filter(function(a){return /^(eng|en)(?:[-_].*)?$/i.test(a.lang);}).length;
      var other=atmos.length-ruAtmos-enAtmos, labels=[];
      if(ruAtmos)labels.push('русский '+ruAtmos);
      if(enAtmos)labels.push('английский '+enAtmos);
      if(other)labels.push('другие/неопределённые '+other);
      row('Dolby Atmos: '+labels.join(' · '));
    }else row('Dolby Atmos: не обнаружен при анализе');
    var all=orderedAudio(r.a).map(function(a){return audioLabel(a,C.fmtRate);});
    var technical=[
      {title:'Оценка видео: '+(r.videoRating.score?r.videoRating.score+'/5':'—'),subtitle:!v.rate?'Нет отдельного битрейта видео · общий включает звук и другие потоки':r.videoRating.reason},
      {title:'Оценка русского звука: '+(r.audioRating.score?r.audioRating.score+'/5':'—'),subtitle:r.audioRating.reason},
      {title:'Шкала звука',subtitle:'5 — Dolby Plus Atmos или 5.1/7.1 без потерь; 4 — Dolby Plus 5.1 от 640 Кбит/с, 7.1 от 768 Кбит/с, либо 3–5 каналов без потерь; 3 — прочий многоканальный звук со сжатием; 2 — стерео; 1 — моно. Пороги условные.'},
      {title:'Как читать оценки',subtitle:'5 — максимальный технический потенциал; 1 — минимальный; серый — нет оценки. Оценка ориентировочная, не измеряет качество мастеринга. Настроено для Sony 4K + Canton + Apple TV/Infuse.'},
      {title:'Разрешение и кодек',subtitle:v.res+' · '+(v.w&&v.h?v.w+'×'+v.h:'размер ?')+' · '+v.codec+(v.profile?' / '+v.profile:'')+' · '+(v.depth?v.depth+' бит':'глубина ?')},
      {title:'HDR и частота кадров',subtitle:v.hdr.join(' / ')+' · '+(v.fps?v.fps.toFixed(3)+' кадр/с':'fps ?')},
      {title:'Битрейт видео',subtitle:C.fmtRate(v.rate,true)},
      {title:'Контейнер и общий битрейт',subtitle:(r.format||'?')+' · '+(r.total?C.fmtRate({value:r.total},true)+(r.estimated?' (расчёт)':' (общий)'):'битрейт ?')},
      {title:'Цвет и развёртка',subtitle:[v.prim,v.matrix,v.transfer].map(function(x){return x||'?';}).join(' / ')+' · '+(v.field||'?')},
      {title:'Видеопотоков: '+r.count,subtitle:'В сводке показан основной поток'},
      {title:'Русских дорожек: '+r.ru.length,subtitle:r.hints.length?'Предположительно русских: '+r.hints.length:'Язык по метаданным'}
    ];
    r.warnings.forEach(function(a){technical.push({title:'Несоответствие',subtitle:a});});
    r.notes.forEach(function(a){technical.push({title:'Уточнение',subtitle:a});});
    technical.push({title:'Ограничения анализа',subtitle:'* Битрейт по тегу, не измерен. HDR10+ может не обнаружиться. Источник, апскейл и качество сведения не доказаны.'});
    applyReport(panel,{audio:all,technical:technical});
  }

  function title(el){return el.Title||el.title||el.name||el.filename||'';}
  var scan=null,serial=0;
  function rows(parent){
    var out=[];
    $(parent).children().each(function(){
      var j=$(this).data('lqcJob');
      if(j&&j.item[0]===this)out.push(j);
    });
    return out;
  }
  function notice(t){if(L.Noty)L.Noty.show(t);}
  function rank(j){
    var r=j.reportHost===base()&&j.report;
    var v=r&&r.videoRating.score,a=r&&r.audioRating.score;
    // Keep unavailable metrics distinct from a measured low score.
    return [!r?0:!r.ru.length?1:2,3*(v||0)+2*(a||0),
      r&&r.v.rate?r.v.rate.value:0,Number(j.el.Seeders||j.el.seeders)||0];
  }
  function arrange(parent,original){
    var list=rows(parent);
    if(!list.length)return;
    var slots=list.map(function(j){
      j.rank=rank(j);
      var marker=root.document.createComment('lqc');
      parent.insertBefore(marker,j.item[0]);
      return marker;
    });
    list.sort(function(x,y){
      if(!original)for(var i=0;i<x.rank.length;i++){
        var d=y.rank[i]-x.rank[i];if(d)return d;
      }
      return x.serial-y.serial;
    });
    list.forEach(function(j,i){parent.replaceChild(j.item[0],slots[i]);});
    $(parent).data('lqcSorted',!original);
    L.Controller.toggle('content');
    L.Controller.collectionFocus(list[0].item[0],$(parent));
  }
  function endScan(b,cancel,discard){
    if(!b||scan!==b)return;
    scan=null;
    jobs=jobs.filter(function(j){return j.batch!==b;});
    if(b.current&&alive(b.current))status(b.current.panel,'Не проверено');
    if(b.loader)L.Loading.stop();
    if(discard||!$.contains(root.document,b.parent))return;
    if(b.done)arrange(b.parent,false);
    notice((cancel?'Остановлено. ':'')+'Проверено '+b.done+' из '+b.list.length+' · с данными '+b.good);
  }
  function step(b){
    if(scan!==b)return;
    if(!alive(b.list[0]))return endScan(b,true,true);
    if(b.done>=b.list.length)return endScan(b,false);
    L.Loading.setText('Проверено '+b.done+' из '+b.list.length+' · Назад — остановить');
    var j=Object.assign({},b.list[b.done],{batch:b});
    b.current=j;
    status(j.panel,'Анализ FFprobe…');
    jobs.push(j);pump();
  }
  function sortStart(parent){
    if(scan)return;
    var host=base();
    if(!host)return notice('Настрой TorrServer');
    if(!L.Loading||!L.Loading.setText)return notice('Обнови Lampa для проверки списка');
    root.clearTimeout(focusTimer);
    jobs.forEach(function(j){j.item.removeData('lqcQueued');status(j.panel,'Не проверено');});
    jobs=[];
    // Lampa renders 20 releases at a time. Use only this activity's filtered pages.
    try{
      var active=L.Activity.active(),comp=active.activity.component;
      if(comp&&comp.next&&$.contains($(comp.render())[0],parent)){
        for(var i=0;i<15;i++){
          var n=parent.children.length;comp.next();
          if(parent.children.length===n)break;
        }
      }
    }catch(ignore){}
    var list=rows(parent);
    if(!list.length)return notice('Нет раздач для проверки');
    list.forEach(function(j){
      j.epoch=epoch;j.host=host;j.key=host+'|release|'+(j.hash||j.link);
    });
    var b=scan={parent:parent,list:list,done:0,good:0,loader:true};
    L.Loading.start(function(){endScan(b,true);},'Проверка раздач');
    step(b);
  }
  function qualityMenu(e){
    var parent=$(e.item)[0].parentNode;
    if(!parent||!$(e.item).data('lqcJob'))return;
    if($(parent).data('lqcSorted'))e.menu.unshift({title:'Вернуть исходный порядок',onSelect:function(){
      L.Controller.toggle('content');arrange(parent,true);
    }});
    e.menu.unshift({title:'Сортировать по качеству',subtitle:'Видео 60% · Русский звук 40%',onSelect:function(){
      L.Controller.toggle('content');sortStart(parent);
    }});
  }
  function pump(){if(running)return;while(jobs.length&&!alive(jobs[0])){var skip=jobs.shift();if(skip.batch)endScan(skip.batch,true,true);}if(!jobs.length)return;var j=jobs.shift();running=true;var finished=false;
    function finish(m,e,meta){if(finished)return;finished=true;running=false;j.item.removeData('lqcQueued');if(alive(j)){if(m){var r=C.analyze(m,title(j.el));if(r){if(j.mode==='list'){if(meta&&meta.id&&(j.hash||j.link))save(j.key,{hash:meta.hash,id:meta.id,m:m});compact(j.panel,r);}else {detail(j.panel,r,'');autoClip(j,m,r);}}else if(j.mode==='list')status(j.panel,'Видео не найдено','#ffd18a');else detail(j.panel,null,'Видео не найдено');}else if(j.mode==='list')status(j.panel,e||'Не проверено','#ffd18a');else detail(j.panel,null,e);}if(j.batch&&scan===j.batch){
      var b=j.batch;
      if(!alive(j))endScan(b,true,true);
      else{
        var original=b.list[b.done++];
        original.report=r||null;original.reportHost=j.host;
        if(r)b.good++;
        b.current=null;
        root.setTimeout(function(){step(b);},0);
      }
    }
    root.setTimeout(pump,0);}
    try{
      if(!j.host)return finish(null,'TorrServer не настроен');
      if(j.mode==='file'){var id=Number(j.el.id);if(!j.hash||!isFinite(id)||id<1||id%1)return finish(null,'Не определён файл');return probe(j.host,j.hash,id,finish);}
      var saved=(j.hash||j.link)?cached(j.key):null;if(saved)return finish(saved.m,'',saved);
      function still(){if(alive(j))return true;finish(null,'');return false;}
      function inspect(hash,r,attempt){if(!still())return;var obj=r&&r.torrent?r.torrent:r,files=obj&&obj.file_stats,p=C.pickFiles(files);
        if(p.kind==='multiple')return finish(null,p.count+' видеофайлов · открой раздачу');
        if(p.kind==='unknown')return finish(null,'Тип или номер видеофайла не определён · открой раздачу');
        if(p.kind==='single')return probe(j.host,hash,p.id,function(m,e){finish(m,e,{hash:hash,id:p.id});});
        if(attempt>=4)return finish(null,'Нет списка файлов · повтори наведение');
        root.setTimeout(function(){if(still())req(j.host,'/torrents',{action:'get',hash:hash},function(next,e){inspect(hash,next,attempt+1);});},1500);
      }
      function add(){if(!still())return;var link=j.link||(j.hash?'magnet:?xt=urn:btih:'+j.hash:'');if(!link)return finish(null,'Нет ссылки · открой раздачу');
        req(j.host,'/torrents',{action:'add',link:link,save_to_db:false},function(r,e){if(!still())return;var obj=r&&r.torrent?r.torrent:r,h=C.hexHash(obj&&obj.hash)||C.hexHash(r&&r.hash)||j.hash;if(e||!h)return finish(null,e||'Не получен хеш');inspect(h,r,0);});
      }
      if(j.hash)req(j.host,'/torrents',{action:'get',hash:j.hash},function(r,e){if(!still())return;var obj=r&&r.torrent?r.torrent:r;if(obj&&Array.isArray(obj.file_stats)&&obj.file_stats.length)inspect(j.hash,r,0);else if(!e||/HTTP (400|404)/.test(e))add();else finish(null,e);});else add();
    }catch(e){finish(null,'Ошибка анализа');}
  }
  function enqueue(j){j.generation=generation;if(!alive(j)||j.item.data('lqcQueued'))return;j.item.data('lqcQueued',true);jobs.forEach(function(x){x.item.removeData('lqcQueued');if(alive(x))status(x.panel,'Не проверено');});jobs=[j];status(j.panel,'Анализ FFprobe…');pump();}
  function reset(newMode){stopTracker();stopAuto();stopMI();resumeRows=[];if(scan)endScan(scan,true,true);epoch++;mode=newMode;root.clearTimeout(focusTimer);jobs.forEach(function(j){j.item.removeData('lqcQueued');});jobs=[];}
  function mount(e,file){
    var el=e.element||{},item=$(e.item);if(!item.length||item.data('lqc2'))return;item.data('lqc2',true);
    var panel=$('<div class="lqc2">').css({'margin-top':'.35em','font-size':file?'.85em':'.90em','line-height':'1.35','padding':file?'.6em':'0','background':file?'rgba(0,0,0,.2)':'transparent'});
    if(file){item.after(panel);mountReportActions(panel,item,$,L,reportMenu,el,currentMovie(e));}else item.append(panel);
    var host=base(),link=linkOf(el),hash=hashOf(el,link),key=host+'|release|'+(hash||link),j={el:el,item:item,panel:panel,host:host,hash:hash,link:link,key:key,epoch:epoch,mode:file?'file':'list'};
    if(!file){if(hash&&trackerId(el.Link||el.link))releasePages[hash]=trackerId(el.Link||el.link);j.serial=serial++;item.data('lqcJob',j);}
    var result=!file&&(hash||link)?cached(key):null;if(result){compact(panel,C.analyze(result.m,title(el)));return;}
    status(panel,'Не проверено');
    function start(){if(scan||mode!==j.mode||!$.contains(root.document,item[0]))return;j.epoch=epoch;var nextHost=base();if(file&&j.host===nextHost&&panel.data('lqcReport'))return;j.host=nextHost;j.key=j.host+'|release|'+(j.hash||j.link);if(!alive(j))return;root.clearTimeout(focusTimer);focusTimer=root.setTimeout(function(){if(!scan&&alive(j)){var c=!file&&(j.hash||j.link)&&cached(j.key);if(c){compact(panel,C.analyze(c.m,title(el)));return;}enqueue(j);}},file?100:950);}
    item.on('hover:focus.lqc2',start);item.on('hover:blur.lqc2',function(){root.clearTimeout(focusTimer);});
    if(file&&e.items&&e.items.length===1)root.setTimeout(start,0);
    else if(item.hasClass('focus'))root.setTimeout(start,0);
  }
  function init(){if(installed)return;installed=true;watchReturn();
    $('<style>').text('.lqc-infuse:before{content:"";display:inline-block;width:1.24em;height:1.24em;vertical-align:-.25em;margin-right:.45em;border-radius:24%;background:url("https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/69/38/3e/69383e25-74c5-c9e0-40e3-b08c13ed93ce/Placeholder.mill/200x200Icon.ApSiOS01-75.webp") center/contain no-repeat}.lqc-report-action.focus{background:rgba(255,255,255,.27)!important;outline:2px solid rgba(255,255,255,.9);outline-offset:-2px}').appendTo('head');
    L.Listener.follow('torrent',function(e){if(!e)return;try{if(e.type==='onlong'&&e.item&&Array.isArray(e.menu))qualityMenu(e);if(e.type==='list_open'||e.type==='open'){listToken={};listTitles=[];releasePages={};reset('list');}if(e.type==='render'){if(mode!=='list')reset('list');mount(e,false);}if(e.type==='list_close'||e.type==='close')reset('other');}catch(x){}});
    L.Listener.follow('torrent_file',function(e){if(!e)return;try{if(e.type==='onenter'){stopTracker();stopAuto();stopMI();}if(e.type==='list_open')reset('file');if(e.type==='render'){if(mode!=='file')reset('file');mount(e,true);}if(e.type==='onlong'&&e.item&&Array.isArray(e.menu)){var opener=$(e.item).data('lqcReportOpen');if(typeof opener==='function'){e.menu.unshift({title:'Infuse · указать минуту',onSelect:function(){L.Controller.toggle('modal');opener('minute');}});
      e.menu.unshift({title:'Открыть в Infuse',onSelect:function(){L.Controller.toggle('modal');opener('infuse');}});e.menu.push({title:'Quality Check: аудиодорожки',onSelect:function(){L.Controller.toggle('modal');root.setTimeout(function(){opener('audio');},0);}});e.menu.push({title:'Quality Check: технические сведения',onSelect:function(){L.Controller.toggle('modal');root.setTimeout(function(){opener('technical');},0);}});}}if(e.type==='list_close'){reset('list');var prev=recent();capture(prev);if(prev&&!(prev.point&&prev.point.frac))snapshot(prev);}}catch(x){}});
  }
  if(root.appready)init();else L.Listener.follow('app',function(e){if(e.type==='ready')init();});
})(root,core);
})(typeof window!=='undefined'?window:null);


