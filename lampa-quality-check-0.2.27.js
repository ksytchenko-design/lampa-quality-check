/* Lampa Quality Check v0.2.27 — on-demand technical analysis */
(function(root){
var core=(function qualityCore() {
  var U='не определён';
  function n(x){return x!==null&&x!==undefined&&x!==''&&isFinite(Number(x))&&Number(x)>0?Number(x):null;}
  function str(x){return typeof x==='string'?x.trim():'';}
  function known(x){var s=str(x);return s&&!/^(unknown|unspecified|n\/a|reserved|und)$/i.test(s)?s:'';}
  function tags(s){var o={}, t=s.tags||{};Object.keys(t).forEach(function(k){o[k.toLowerCase()]=t[k];});return o;}
  function normalize(raw){try{if(typeof raw==='string')raw=JSON.parse(raw);if(raw&&raw.response&&raw.response.metadata)raw=raw.response.metadata;if(typeof raw==='string')raw=JSON.parse(raw);return raw&&Array.isArray(raw.streams)?raw:null;}catch(e){return null;}}
  function rate(s){if(s.lqcRate)return s.lqcRate;var b=n(s.bit_rate),t=tags(s);return b?{value:b,src:'FFprobe'}:n(t.bps||t['bps-eng'])?{value:n(t.bps||t['bps-eng']),src:'тег'}:null;}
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

  var ch=a.channels;
  if(!ch&&/^[1-9]\.[0-9]$/.test(a.ch))ch=Number(a.ch.charAt(0))+Number(a.ch.charAt(2));
  if(!ch||a.codec==='кодек ?')return result(null,'Недостаточно данных о кодеке или каналах');
  if(ch===1)return result(1,'Моно');
  if(ch===2)return result(2,'Стерео');
  if(a.codec==='EAC3 Atmos'&&ch>=6)return result(5,'Dolby Digital Plus Atmos · при активном Atmos на Canton');
  if(a.lossless){
    var note=/ Atmos$| DTS:X$/.test(a.codec)?'; объектные эффекты не передаются в Infuse':'';
    return result(ch>=6?5:4,'Многоканальный звук без потерь (PCM на Apple TV)'+note);
  }
  var rate=a.rate&&a.rate.value, high=ch>=8?768000:640000;
  if(ch>=6&&((a.codec==='AC3'&&rate>=640000)||(a.codec==='DTS'&&rate>=1500000)))return result(4,'Объёмный звук с высоким битрейтом');
  if(a.codec==='EAC3'&&ch>=6&&rate>=high)return result(4,'Dolby Digital Plus: высокий битрейт для числа каналов (от '+high/1000+' Кбит/с)'+(a.rate.src==='тег'?'; битрейт из тега':''));
  if(/^(AC3|EAC3|DTS|AAC|OPUS|MP3|VORBIS|WMA)/i.test(a.codec))return result(3,'Многоканальный звук со сжатием'+(a.codec==='EAC3'&&!rate?'; битрейт не определён':''));
  return result(null,'Кодек не оценён');
}
  function dvInfo(v,other,mi){
    var p=v.dvProfile,c=v.dvCompat;
    if(mi&&((p&&mi.p&&p!==mi.p)||(c&&mi.c&&c!==mi.c)))return {label:'Dolby Vision · данные расходятся',ok:false};
    p=p||(mi&&mi.p);c=c||(mi&&mi.c);
    if(p===7)return {label:'DV 7 → HDR10 в Infuse',ok:false};
    if(p===5||p===8&&c===1)return {label:'Dolby Vision '+(p===5?'5':'8.1')+' · совместим',ok:true};
    if(v.dv||mi)return {label:'Dolby Vision'+(p?' '+p:'')+' · совместимость неизвестна',ok:false};
    if(other===7)return {label:'DV 7 в доп. потоке → HDR10 в Infuse',ok:false};
    if(other)return {label:'DV в доп. потоке · совместимость неизвестна',ok:false};
    return {label:(v.hdr10?'HDR10':v.hlg?'HLG':v.hdr[0]==='SDR'?'SDR':'Режим HDR не определён')+' · DV не подтверждён',ok:false};
  }
  function miVision(t){
    if(!t)return null;
    var text=[t.HDR_Format,t.HDR_Format_Profile,t.HDR_Format_String,t.HDR_Format_Compatibility,t.CodecID].join(' ');
    if(!/dolby vision|dvhe\.|dvh1\./i.test(text))return null;
    var m=text.match(/(?:dvhe|dvh1)\.0?([578])\b/i)||text.match(/(?:profile\s*|dolby vision\s+)0?([578])\b/i);
    var p=m?+m[1]:0;
    // The last part of dvhe.08.06 is the level, not the compatibility ID.
    return {p:p,c:p===8&&(/HDR10 compatible/i.test(text)||/HDR10/i.test(t.HDR_Format_Compatibility||'')||/profile\s*8\.1\b/i.test(text))?1:0};
  }
  function systemRating(r,speed){
    var mean=r.total/1e6,video=r.videoRating.score,audio=r.audioRating.score;
    var measured=!!(speed&&isFinite(speed.mbps)&&speed.mbps>0),failed=speed&&speed.failed;
    var available=measured?Math.min(88.6,speed.mbps):88.6,ratio=available/mean;
    var net=!mean||failed?null:ratio>=2?5:ratio>=1.6?4:ratio>=1.3?3:ratio>=1?2:1;
    var verdict=['Нет оценки','Скорости недостаточно','Высокий риск пауз','Возможны паузы','Хороший запас','Большой запас'];
    function fmt(x){return x.toFixed(1).replace('.',',');}
    var source=failed?'Замер не завершён':measured?'Проба '+fmt(speed.mbps)+(speed.mbps>88.6?' · учтено 88,6':''):'Ориентир 88,6';
    var reason=failed?'Проба не завершена · повтори проверку':!mean?'Общий битрейт неизвестен':source+' · файл '+fmt(mean)+' Мбит/с · '+verdict[net];
    if(measured&&speed.at&&Date.now()-speed.at>=60000)reason+=' · '+Math.floor((Date.now()-speed.at)/60000)+' мин назад';
    var overall=video&&audio&&net?Math.min(+(video*.50+audio*.25+net*.25).toFixed(1),[0,2,3,4,5,5][net]):null;
    return {net:{score:net,reason:reason},overall:{score:overall,reason:overall?verdict[net]+(measured?' · проба фрагмента':' · по прошлому замеру'):'Для итога нужны видео, русский звук и скорость'}};
  }
  function videoRating(v){
  function result(score,reason){return {score:score,reason:reason};}
  if(!v||!v.w||!v.h||!v.rate||!v.rate.value||!v.fps)return result(null,'Недостаточно данных о разрешении, битрейте или частоте кадров');
  var codec=v.codec.toUpperCase(), efficient=/^(HEVC|H265|AV1|VP9)$/.test(codec), avc=/^(H264|AVC|VP8)$/.test(codec), legacy=/^(MPEG2VIDEO|MPEG4|VC1|WMV3|MPEG1VIDEO)$/.test(codec);
  if(!efficient&&!avc&&!legacy)return result(null,'Кодек не оценён');
  if(v.res==='8K')return result(null,'8K: совместимость с 4K-системой не оценена');
  // Heuristic, not a measured image quality metric. Normalize to 24fps full UHD.
  var equivalent=v.rate.value/1000000*(3840*2160*24)/(v.w*v.h*v.fps);
  var high=efficient?25:avc?40:50, medium=efficient?12:avc?20:25;
  var tier=equivalent>=high?2:equivalent>=medium?1:0;
  var hdr=v.depth>=10&&(v.compatibleDV||v.hdr10||v.hlg||v.transfer==='smpte2084'||v.dv&&(v.dvProfile===5||v.dvProfile===8&&[1,4].indexOf(v.dvCompat)>=0));
  var score;
  if(v.res==='4K')score=tier===2?(hdr?5:4):tier===1?(hdr?4:3):2;
  else if(/^(1080p|1440p|2K)$/.test(v.res))score=tier>=1?3:2;
  else if(v.res==='720p')score=tier>=1?2:1;
  else score=1;
  var reason=v.res+'; '+(tier===2?'высокий':tier===1?'умеренный':'низкий')+' ориентировочный битрейт для кодека и частоты кадров'+(hdr?'; HDR':v.depth?'; HDR-бонус не подтверждён':'; глубина цвета неизвестна')+(v.rate.src==='тег'?'; битрейт из тега':'');
  if(v.compatibleDV&&v.res==='4K'&&hdr&&tier===1&&equivalent>=20)score=5;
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
  var bitrate=v.rate?(v.rate.src==='выборка'?'≈ ':'')+(v.rate.value/1000000).toFixed(1).replace('.',',')+' Мбит/с'+(v.rate.src==='тег'?' (тег)':''):'битрейт не определён';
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
    var dv=dvInfo(v,vv.some(function(x){return x!==main&&video(x).dvProfile===7;})?7:extraDV,main.lqcVision);v.compatibleDV=dv.ok;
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
    if(m.lqcSampling)notes.push(m.lqcSampling);
    if(m.lqcNote)notes.push(m.lqcNote);
    if(a.some(function(x){return x.clip;}))notes.push('Язык дорожек уточнён по CLPI и ID потока');
    var aline=ru.length?'Русский: '+plainAudio(ru[0],ru.length-1):hints.length?'Русский? '+plainAudio(hints[0],hints.length-1)+' (по названию)':!a.length?'Звук: дорожек не найдено':unknown?'Русский: язык не определён':'Русский звук не обнаружен';
    return {dv:dv,speed:m.lqcSpeed,v:v,a:a,ru:ru,hints:hints,unknown:unknown,warnings:warnings,notes:notes,vline:vline,aline:aline,videoRating:videoRating(v),audioRating:audioRating(ru[0]),partial:!v.w||!v.h||!v.depth||!v.rate||v.hdr[0]==='HDR ?'||notes.length>0,format:known(f.format_name),total:total||estimate,estimated:!!estimate,totalMI:!!m.lqcTotalMI,count:vv.length};
  }
  function pickFiles(files){if(!Array.isArray(files)||!files.length)return {kind:'wait'};var vids=files.filter(function(f){return f&&/\.(mkv|mk3d|mp4|avi|m4v|mov|ts|m2ts|mpg|mpeg|webm|wmv|vob|flv|asf|ogv|3gp|mxf|rmvb|mts)$/i.test(str(f.path||f.name));});if(vids.length>1)return {kind:'multiple',count:vids.length};if(!vids.length)return {kind:'unknown'};var id=n(vids[0].id);return id&&id%1===0?{kind:'single',id:id}:{kind:'unknown'};}
  function hexHash(x){var s=str(x),m=s.match(/^(?:[a-f0-9]{40}|[a-z2-7]{32})$/i)||s.match(/urn:btih:([a-f0-9]{40}|[a-z2-7]{32})(?:[&#]|$)/i);if(!m)return '';var h=m[1]||m[0];if(h.length===40)return h.toLowerCase();var out='',bits=0,b=0,abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';for(var i=0;i<h.length;i++){b=(b<<5)|abc.indexOf(h[i].toUpperCase());bits+=5;if(bits>=8){bits-=8;out+=('0'+((b>>bits)&255).toString(16)).slice(-2);}}return out;}
  return {systemRating:systemRating,miVision:miVision,analyze:analyze,normalize:normalize,pickFiles:pickFiles,hexHash:hexHash,fmtRate:fmtRate,depth:depth,videoRating:videoRating,audioRating:audioRating};
})();
if(typeof module==='object'&&module.exports){module.exports=core;return;}
(function installQuality(root,C){
  'use strict';
  if(!root||root.lampa_quality_check_loaded)return;
  var L=root.Lampa,$=root.jQuery||root.$;
  if(!L||!$||!L.Listener)return;
  root.lampa_quality_check_loaded=true;
  var installed=false,cache={},order=[],epoch=0,mode='idle';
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
  var awaitingProbe={};
  function probe(host,hash,id,cb){
    var k=host+'|'+hash+'|'+id,x=cached(k);
    if(x)return cb(x,'');
    if(awaitingProbe[k])return awaitingProbe[k].push(cb);
    awaitingProbe[k]=[cb];
    req(host,'/ffp/'+hash+'/'+id,null,function(raw,e){
      var m=C.normalize(raw),listeners=awaitingProbe[k];
      delete awaitingProbe[k];
      if(m&&m.streams.length)save(k,m);else m=null;
      listeners.forEach(function(fn){fn(m,m?'':e||'FFprobe не вернул данные');});
    });
  }
  function linkOf(el){var a=[el.MagnetUri,el.magnet,el.magnet_uri,el.Link,el.link,el.url];for(var i=0;i<a.length;i++){var x=typeof a[i]==='string'?a[i].trim():'';if(/^magnet:\?/i.test(x))return x;}for(var j=0;j<a.length;j++){var y=typeof a[j]==='string'?a[j].trim():'';if(/^https?:\/\//i.test(y))return y;}return '';}
  function hashOf(el,link){return C.hexHash(el.torrent_hash)||C.hexHash(el.info_hash)||C.hexHash(el.InfoHash)||C.hexHash(el.hash)||C.hexHash(el.MagnetUri)||C.hexHash(link);}
  function ratingLine(panel,t,color,rating){
  var score=rating&&rating.score!=null?Math.round(rating.score):null;
  var palette=['','#ef8583','#e6ac75','#e7d17f','#b7dd83','#76dca1'];
  var wrap=$('<div>').css({'display':'flex','align-items':'center','gap':'.42em','min-width':'0','line-height':'1.35'});
  var bars=$('<span>').css({'display':'inline-flex','gap':'.13em','align-items':'center','flex':'0 0 auto','width':'2.2em'}).attr('title',rating?rating.reason:'Не оценено').attr('aria-label',score?'Оценка '+score+' из 5':'Не оценено');
  for(var k=0;k<5;k++)bars.append($('<span>').css({'display':'block','width':'.28em','height':'.78em','border-radius':'1px','background':score&&k<score?palette[score]:'rgba(180,195,210,.25)'}));
  var text=$('<span>').css({color:color,'min-width':'0','white-space':'nowrap','overflow':'hidden','text-overflow':'ellipsis','flex':'1 1 auto'}).text(t);
  wrap.append(bars).append(text);panel.append(wrap);
}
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
      if(a.rating)ratingLine(item,a.title,'inherit',a.rating);
      else item.append($('<div class="selectbox-item__title">').text(a.title));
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
  var resumeRows=[],infuseRequested=false;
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
    if(infuseRequested&&mode==='file'&&Date.now()-x.at>1500)snapshot(x,updateRows);
  }
  function watchReturn(){
    if(!root.addEventListener)return;
    root.addEventListener('pageshow',returned);
    root.addEventListener('focus',returned);
    if(root.document&&root.document.addEventListener)root.document.addEventListener('visibilitychange',function(){
      if(!root.document.hidden)returned();
    });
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
        infuseRequested=true;root.location.assign(url);
        // A suspended web view can resume timers without a focus or pageshow event.
        var launch=lastLaunch;
        if(launch&&root.setTimeout)root.setTimeout(function(){
          if(launch===lastLaunch&&Date.now()-launch.at>5000&&!(root.document&&root.document.hidden))returned();
        },1200);
        return true;
      }catch(failed){infuseRequested=false;persistLaunch(old);throw failed;}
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
  // On-demand test. Keep playback and FFprobe independent from the optional module.
  var miJob=null,miURL='https://cdn.jsdelivr.net/npm/mediainfo.js@0.3.5/dist/';
  function stopMI(){
    if(miJob)miJob.cancel();
  }
  // Only use the current search result and its rendered text. Never store estimates.
  function preview(el,item){
    var dom=item[0]&&item[0].textContent||'';
    var title=String(el.Title||el.title||el.name||el.filename||dom).slice(0,1600);
    var t=(title+' '+dom.slice(0,1600)+' '+(el.Quality||el.quality||'')+' '+(el.Resolution||el.resolution||'')).replace(/_/g,' ').toUpperCase();
    var choices=[
      [/\b(?:2160[PI]?|4K|3840[XХ×]2160)\b/,'4K',4],
      [/\b(?:1080[PI]?|FHD|FULL[ .-]?HD|1920[XХ×]1080)\b/,'1080',3],
      [/\b(?:720[PI]?|1280[XХ×]720)\b/,'720',2],
      [/\b(?:576[PI]?|480[PI]?|SD)\b/,'SD',1]
    ].filter(function(c){return c[0].test(t);});
    if(choices.length!==1)return null;
    var c=choices[0],score=c[2],parts=[c[1]==='1080'?'FHD':c[1]==='720'?'HD':c[1]];
    var hdr=/\bHDR(?:10)?\b/.test(t)&&!/\b(?:SDR|NO[ .-]?HDR)\b|БЕЗ HDR/.test(t);
    if(hdr){parts.push(/\bHDR10\+/.test(t)?'HDR10+':/\bHDR10\b/.test(t)?'HDR10':'HDR');score++;}
    if(/\b(?:DOLBY[ .-]?VISION|DOVI|DV)\b/.test(t))parts.push('DV?');
    var rate=String(el.Bitrate||el.bitrate||el.BitRate||'').match(/^\s*(\d+(?:[.,]\d+)?)\s*(?:Мбит\/с|Mbps|Mbit\/s)\s*$/i)||
      dom.match(/(?:Битрейт|Bitrate)\s*:?\s*(\d+(?:[.,]\d+)?)\s*(?:Мбит\/с|Mbps|Mbit\/s)/i);
    if(rate){
      var mbps=Number(rate[1].replace(',','.'));
      if(mbps>0&&mbps<10000){
        var ratio=88.6/mbps;
        score=Math.min(score,ratio<1?2:ratio<1.3?3:ratio<1.6?4:5);
        if(ratio<1.3)parts.push('риск пауз');
      }
    }
    return {score:score,label:parts.join(' · ')};
  }

  var briefKey='lqc.brief.26',briefs=[],visible=[],expireBrief;
  try{
    var savedBriefs=JSON.parse(root.localStorage.getItem(briefKey));
    if(Array.isArray(savedBriefs))briefs=savedBriefs.filter(function(b){
      return b&&/^[0-9a-f]{40}$/.test(b.h)&&typeof b.label==='string'&&b.label.length<128&&
        b.at>Date.now()-30*86400000&&b.at<=Date.now()&&b.v>0&&b.v<=5&&b.a>0&&b.a<=5;
    }).slice(0,100);
  }catch(ignore){}
  function getBrief(h){
    for(var i=0;i<briefs.length;i++)if(briefs[i].h===h&&Date.now()-briefs[i].at<30*86400000)return briefs[i];
  }
  function paintBrief(row){
    var old=row.item.data('lqcBadge');
    if(old){if(old.remove)old.remove();row.item.removeData('lqcBadge');}
    var b=getBrief(row.h),p=row.preview;
    if(!b&&!p)return;
    var now=Date.now(),fresh=b&&b.until>now&&b.server===endpointId()&&b.score>0;
    var badge=$('<div class="lqc-brief">').css({'font-size':'.83em','margin-top':'.24em','pointer-events':'none','white-space':'nowrap','overflow':'hidden','text-overflow':'ellipsis'});
    if(!b){
      ratingLine(badge,'По описанию · ≈ '+p.score+'/5 · '+p.label,'inherit',{score:p.score,reason:'Предварительно по формату и доступному битрейту выдачи'});
      row.item.append(badge);row.item.data('lqcBadge',badge);return;
    }
    var label=b.label+(b.multi?' · файл №'+b.id:'');
    if(fresh)ratingLine(badge,(b.approx?'≈ ':'')+String(b.score).replace('.',',')+'/5 · '+label,'inherit',{score:b.score,reason:'С учётом скорости'});
    else badge.text(label+' · Видео '+(b.sample?'≈':'')+b.v+'/5 · Звук '+b.a+'/5');
    row.item.append(badge);row.item.data('lqcBadge',badge);
    if(fresh&&(!expireBrief||b.until<expireBrief.at)){
      if(expireBrief)root.clearTimeout(expireBrief.timer);
      expireBrief={at:b.until,timer:root.setTimeout(function(){
        expireBrief=null;visible.forEach(paintBrief);
      },b.until-now+30)};
    }
  }
  function listRender(e){
    if(!e.item||!e.element)return;
    var item=$(e.item),el=e.element,h=C.hexHash(el.MagnetUri)||hashOf(el,linkOf(el));
    if(!item.length)return;
    visible=visible.filter(function(x){return x.item[0]!==item[0];});
    var row={item:item,h:h,preview:preview(el,item)};
    if(h){visible.push(row);if(visible.length>500)visible.shift();}
    paintBrief(row);
  }
  function rememberBrief(panel,r){
    var source=panel.data('lqcSource'),a=r.ru[0],v=r.v;
    if(!source||!source.h)return;
    if(!a||!r.videoRating.score||!r.audioRating.score){
      var stale=getBrief(source.h);
      if(stale&&stale.id===source.id){
        briefs.splice(briefs.indexOf(stale),1);
        try{root.localStorage.setItem(briefKey,JSON.stringify(briefs));}catch(ignore){}
        visible.forEach(function(row){if(row.h===source.h)paintBrief(row);});
      }
      return;
    }
    var dv=r.dv.ok?(r.dv.label.indexOf('8.1')>=0?'DV 8.1':'DV 5'):
      /DV 7/.test(r.dv.label)?'HDR10 (DV 7)':v.hdr10?'HDR10':v.hlg?'HLG':v.dv?'DV?':v.hdr[0]==='SDR'?'SDR':'';
    var snd=a.codec==='EAC3 Atmos'?'Atmos':a.ch;
    var stamp=Date.now(),sample=v.rate&&v.rate.src==='выборка';
    var previous=getBrief(source.h),speed=r.speed;
    var b={h:source.h,id:source.id,multi:source.multi||!!(previous&&(previous.multi||previous.id!==source.id)),
      label:v.res+(dv?' · '+dv:'')+' · Рус '+snd,v:r.videoRating.score,a:r.audioRating.score,
      at:stamp,sample:sample,approx:sample||!speed||!speed.mbps||r.estimated,
      until:((speed&&speed.at)||stamp)+600000,server:endpointId(),score:C.systemRating(r,speed).overall.score};
    briefs=briefs.filter(function(x){return x.h!==b.h;});briefs.unshift(b);briefs.length=Math.min(100,briefs.length);
    try{root.localStorage.setItem(briefKey,JSON.stringify(briefs));}catch(ignore){}
    visible.forEach(function(row){if(row.h===b.h)paintBrief(row);});
  }
  function needsMore(r){
    if(!r)return true;
    var v=r.v;
    return !v.w||!v.h||!v.rate||!v.fps||!v.depth||!r.total||v.codec==='кодек ?'||v.hdr[0]==='HDR ?'||
      (v.dv&&(!v.dvProfile||v.dvProfile===8&&!v.dvCompat))||
      (!r.dv.ok&&r.notes.some(function(n){return /DV не подтверждён|Dolby Vision не подтверждён/.test(n);}))||
      !r.a.length||r.unknown>0||r.a.some(function(a){return a.codec==='кодек ?'||!a.channels;});
  }
  function fullReport(panel,button,extra){
    var r=panel.data('lqcReport'),items=[];
    if(r){
      if(r.checked)try{rememberBrief(panel,r.checked);}catch(ignore){}
      items=r.summary.concat(r.technical.slice(0,2),r.network,r.technical.slice(4,8),r.audio,r.technical.slice(8,-1)); // manual only

    }
    items=items.concat(extra||[]);
    if(r)items=items.concat(r.technical.slice(2,4),r.technical.slice(-1));
    reportMenu('Технические данные',items.length?items:[{title:'Данные ещё не получены'}],button);
  }
  function inspectFile(el,host,button,panel){
    if(miJob){
      var sameButton=miJob.button===button;
      stopMI();
      if(sameButton)return fullReport(panel,button,[{title:'Проверка остановлена'}]);
    }
    var hash=hashOf(el,linkOf(el)),index=Number(el.id),origin=epoch;
    try{
      var u=new root.URL(host);
      if(!hash||!(index>0&&index%1===0)||host!==base()||el.locked||!/^https?:$/.test(u.protocol)||u.username||u.password||u.search||u.hash)throw Error();
    }catch(ignore){return reportMenu('Технические данные',[{title:'Не удалось определить файл или сервер'}],button);}
    var task=miJob={button:button,cancel:function(){
      if(miJob!==task)return;
      miJob=null;
      if(task.clip)task.clip();
      button.text('Технические данные  ›');
    }};
    function active(){
      if(miJob!==task)return false;
      if(epoch!==origin||mode!=='file'||base()!==host||!$.contains(root.document,panel[0])){task.cancel();return false;}
      return true;
    }
    button.text('Проверка файла · отменить');
    probe(host,hash,index,function(m,e){
      if(!active())return;
      var r=m&&C.analyze(m,title(el));
      function proceed(){
        if(!active())return;
        if(r)detail(panel,r,'');
        miJob=null;button.text('Технические данные  ›');
        testMI(el,host,button,panel,needsMore(r));
      }
      if(!r||!r.unknown||!root.XMLHttpRequest||!root.DataView||!root.Uint8Array||
         !/\.m2ts$/i.test(el.path||el.filename||'')||
         !m.streams.some(function(s){return s&&s.codec_type==='audio'&&pidOf(s.id);}))return proceed();
      button.text('Языки Blu-ray · отменить');
      task.clip=loadClip(host,hash,index,function(map,note){
        if(!active())return;
        mergeClip(m,map,note);r=C.analyze(m,title(el));proceed();
      });
    });
  }
  function testMI(el,host,button,panel,need){
    if(miJob){var again=miJob.button===button;stopMI();if(again)return fullReport(panel,button,[{title:'Углублённая проверка остановлена'}]);}
    if(!root.Promise||need&&!root.WebAssembly||!root.Uint8Array){
      return fullReport(panel,button,[{title:'MediaInfo недоступен на этом устройстве'}]);
    }
    var stage='',job=miJob={button:button,cancel:cancel},engine,xhr,timer,script,bytes=0,reads=0,rows=[];
    var hash=hashOf(el,linkOf(el)),index=Number(el.id),size=Number(el.length||el.size_bytes),url;
    var prior=cached('deep|'+host+'|'+hash+'|'+index);
    if(prior&&panel.data('lqcReport')&&host===base()){miJob=null;return fullReport(panel,button,prior);}
    var P=root.Promise;
    function check(){if(host!==base()||mode!=='file'||!$.contains(root.document,panel[0]))cancel();if(miJob!==job)throw Error('cancel');}
    function cancel(){
      if(miJob!==job)return;
      miJob=null;root.clearTimeout(timer);if(job.stopClip)job.stopClip();
      if(xhr)xhr.abort();
      if(script&&script.parentNode)script.parentNode.removeChild(script);
      button.text('Технические данные  ›');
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
      if(ok&&!reason&&!(panel.data('lqcReport')||{}).retrySpeed&&!rows.some(function(x){return /^Выборка неполная/.test(x.title);}))save('deep|'+host+'|'+hash+'|'+index,rows);
      if(mode==='file'&&host===base()&&$.contains(root.document,panel[0]))fullReport(panel,button,rows);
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
      if(!(n>0&&n<=1048576&&o>=0&&o<size&&o%1===0))return stopRead('Недопустимый диапазон');
      if(reads>=40||bytes+Math.min(n,size-o)>33554432)return stopRead('Лимит фрагментов достигнут');
      if(Date.now()-began>90000)return stopRead('Лимит времени чтения');
      if(seen[o]>=2)return stopRead('Повторное чтение одного участка');
      seen[o]=(seen[o]||0)+1;
      return read(n,o).then(function(a){
        check();

        return a;
      },function(e){
        check();return stopRead(e&&e.diagnostic||'Ошибка запроса фрагмента');
      });
    }
    function read(n,o,sampling){
      check();
      if(!(n>0&&n<=(sampling==='speed'?12582912:sampling?4194304:1048576)&&o>=0&&o<size&&o%1===0))fail('Недопустимый диапазон');
      var len=Math.min(n,size-o);
      if(bytes+len>79691776||reads>=65)fail('Лимит чтения фрагментов');
      reads++;
      return new P(function(resolve,reject){
        var r=xhr=new root.XMLHttpRequest(),done=false;
        function error(msg){if(done)return;done=true;if(xhr===r)xhr=null;reject({diagnostic:msg});r.abort();}
        r.open('GET',url,true);r.responseType='arraybuffer';r.timeout=20000;
        r.setRequestHeader('Range','bytes='+o+'-'+(o+len-1));
        var token=auth();if(token)r.setRequestHeader('Authorization',token);
        r.onreadystatechange=function(){
          if(r.readyState===2&&r.status&&r.status!==206)error('HTTP '+r.status+(r.status===200?' · сервер не вернул фрагмент':''));
        };
        r.onprogress=function(e){if(e.loaded>len)error('Ответ больше запроса');};
        r.onerror=function(){error('Нет доступа к потоку · сеть или ограничения Luxo');};
        r.onabort=function(){if(!done)reject({diagnostic:'Остановлено'});};
        r.ontimeout=function(){error('Сервер не ответил за 20 с');};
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
      var meta=cached(host+'|'+hash+'|'+index),current=meta&&C.analyze(meta,'');
      if(current&&!current.unknown)return data;
      if(!/\.m2ts$/i.test(el.path||el.filename||'')||!tracks(data).some(function(t){
        return t['@type']==='Audio'&&(!t.Language||t.Language==='und');
      }))return data;
      stage='Проверка CLPI';button.text('MediaInfo · язык Blu-ray · отменить');
      return new P(function(resolve){
        job.stopClip=loadClip(host,hash,index,function(map,note,len){
          clipLang=map;clipBytes=len;clipNote=note||'CLPI · нет совпадения ID';resolve(data);
        });
      });
    }
    // Weight equal byte ranges equally. Only count the selected PID's payload,
    // excluding arrival timestamps, TS/adaptation fields and PES headers.
    function payloadShare(a,pid){
      var used=0,packets=Math.floor(a.length/192);
      if(packets<1000)return null;
      for(var i=0;i<packets;i++){
        var p=i*192+4,end=p+188;
        if(a[p]!==71)return null;
        if(((a[p+1]&31)*256+a[p+2])!==pid)continue;
        if(a[p+1]&128||a[p+3]&192)return null;
        if(!(a[p+3]&16))continue;
        var k=p+4;
        if(a[p+3]&32)k+=1+a[k];
        if(a[p+1]&64){
          if(k+9>end||a[k]||a[k+1]||a[k+2]!==1)return null;
          k+=9+a[k+8];
        }
        if(k>end)return null;
        used+=end-k;
      }
      return used/(packets*192);
    }
    function deepen(data){
      check();
      var key=host+'|'+hash+'|'+index,m=cached(key),r=m&&C.analyze(m,'');
      if(!r)return data;
      var vs=m.streams.filter(function(s){return s&&s.codec_type==='video'&&!(s.disposition&&+s.disposition.attached_pic);});
      var main=vs.filter(function(s){return s.disposition&&+s.disposition['default'];})[0]||vs[0];
      var pid=pidOf(main.id),ts=/\.m2ts$/i.test(el.path||el.filename||'');
      var vids=tracks(data).filter(function(t){return t['@type']==='Video';});
      var match=vids.filter(function(t){
        if(ts&&pid)return pidOf(t.ID)===pid;
        return +t.Width===r.v.w&&+t.Height===r.v.h&&r.v.w>0&&r.v.h>0;
      });
      var t=match.length===1?match[0]:vs.length===1&&vids.length===1&&(!ts||!pid||!pidOf(vids[0].ID))?vids[0]:null;
      if(t){
        if(!main.lqcVision&&!r.dv.ok&&C.miVision(t))main.lqcVision=C.miVision(t);
        if(!r.v.w&&+t.Width>0)main.width=+t.Width;
        if(!r.v.h&&+t.Height>0)main.height=+t.Height;
        if(!r.v.fps&&+t.FrameRate>0)main.avg_frame_rate=String(+t.FrameRate);
        if(!r.v.depth&&+t.BitDepth>0)main.bits_per_raw_sample=String(+t.BitDepth);
        if(r.v.codec==='кодек ?'&&t.Format)main.codec_name=String(t.Format).toLowerCase();
        if(r.v.hdr[0]==='HDR ?'&&/HDR10/.test([t.HDR_Format,t.HDR_Format_Compatibility].join(' '))&&!r.v.transfer&&!r.v.prim){
          main.color_transfer='smpte2084';main.color_primaries='bt2020';
        }
      }
      var general=tracks(data).filter(function(a){return a['@type']==='General';})[0];
      if(!r.total&&general&&+general.OverallBitRate>0){
        m.format=m.format||{};m.format.bit_rate=+general.OverallBitRate;m.lqcTotalMI=true;
      }
      var audio=tracks(data).filter(function(a){return a['@type']==='Audio';});
      m.streams.filter(function(x){return x.codec_type==='audio';}).forEach(function(x){
        if(!pidOf(x.id))return;
        var found=audio.filter(function(a){return pidOf(a.ID)===pidOf(x.id);});
        if(found.length!==1)return;
        var a=found[0],lang=String(a.Language||'').toLowerCase();
        if(!x.channels&&+a.Channels>0)x.channels=+a.Channels;
        if(!x.codec_name&&a.Format)x.codec_name=({'AC-3':'ac3','E-AC-3':'eac3','MLP FBA':'truehd'})[a.Format]||String(a.Format).toLowerCase();
        var tags=x.tags||{},old=tags.language||tags.LANGUAGE||'';
        if(/^(und|unknown|n\/a|)$/i.test(old)&&/^[a-z]{2,3}$/.test(lang)&&lang!=='und'){
          x.tags=Object.assign({},tags,{language:lang});if(tags.LANGUAGE)x.tags.LANGUAGE=lang;
        }
      });
      if(r.v.rate)return data;
      if(t&&ts&&!pid)pid=pidOf(t.ID);
      function assign(value,source,note){
        main.lqcRate={value:value,src:source};m.lqcSampling=note;
        save(key,m);
      }
      if(t&&!ts&&!reason&&+t.BitRate>0&&(!r.total||+t.BitRate<r.total)){
        assign(+t.BitRate,'MediaInfo','Битрейт по данным MediaInfo');return data;
      }
      if(!ts||!pid||!r.total||size<33554432)return data;
      if(m.format&&Number(m.format.size)>0&&Number(m.format.size)!==size){
        rows.push({title:'Размер файла отличается · выборка пропущена'});return data;
      }
      var span=192*Math.floor(4194304/192),sum=0,n=0;
      function next(){
        check();
        if(n===8){
          var rate=Math.round(r.total*sum/n);
          if(rate>0&&rate<r.total)assign(rate,'выборка','≈ по 8 участкам файла · основной видеопоток, без звука');
          return data;
        }
        var offset=Math.floor((size/8*(n+0.5)-span/2)/192)*192;
        button.text('Битрейт видео · '+(n+1)+'/8 · отменить');
        return read(span,offset,true).then(function(a){
          check();var share=payloadShare(a,pid);
          if(share===null)throw Error('M2TS');
          sum+=share;n++;return next();
        });
      }
      return next().catch(function(){check();rows.push({title:'Выборка неполная · '+n+'/8',subtitle:'Битрейт по фрагментам не оценён'});return data;});
    }
    function testSpeed(data){
      check();
      var m=cached(host+'|'+hash+'|'+index);
      if(!m||size<16777216)return data;
      var amount=12582912,offset=Math.min(bytes,Math.floor(size/4),size-amount);
      button.text('Проверка скорости · отменить');
      var started=Date.now();
      return read(amount,offset,'speed').then(function(){
        check();
        var ms=Date.now()-started;
        m.lqcSpeed=ms>=100?{mbps:amount*8/ms/1000,at:Date.now()}:null;
        return data;
      },function(){check();m.lqcSpeed={failed:true,at:Date.now()};return data;});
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
        rows.push({title:(video?'MediaInfo · видео':'MediaInfo · звук')+(t.ID?' · ID '+t.ID:''),subtitle:line});
      });
      if(meta&&Object.keys(clipLang).length)mergeClip(meta,clipLang,'');
      if(meta){var updated=C.analyze(meta,title(el));if(updated)detail(panel,updated,'');}
      if(!count&&!meta)fail(reason||'Потоки не распознаны');
      if(clipNote)rows.unshift({title:clipNote,subtitle:'Язык по номеру дорожки не определяется'});

      finish(true);
    }
    timer=root.setTimeout(function(){finish(false,'Время проверки истекло');},240000);
    if(!need){
      rows.push({title:'TorrServer · данные получены напрямую',subtitle:'Повторный анализ MediaInfo пропущен'});
      if(!(size>=16777216&&size%1===0&&size<=9007199254740991)||!root.XMLHttpRequest)return finish(true);
      var direct=new root.URL(host);
      url=direct.href.replace(/\/+$/,'')+'/stream/'+encodeURIComponent(String(el.path||el.filename||'video').split(/[\\/]/).pop())+'?link='+hash+'&index='+index+'&play';
      P.resolve().then(function(){return testSpeed(null);}).then(function(){
        check();var m=cached(host+'|'+hash+'|'+index),r=m&&C.analyze(m,title(el));
        if(r)detail(panel,r,'');
        finish(true);
      }).catch(function(){finish(false,'Замер скорости не завершён');});
      return;
    }
    step(1,'Загрузка');
    P.resolve().then(function(){check();return load();}).then(function(){
      check();var f=factory();if(!f)fail('Не найдена функция MediaInfo');
      step(2,'WebAssembly');
      return f({format:'object',chunkSize:1048576,locateFile:function(){return miURL+'MediaInfoModule.wasm';}});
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
    }).then(checkClip).then(testSpeed).then(deepen).then(show).catch(function(e){var kind=e&&e.name||'Error';
      if(!/^(?:Error|TypeError|RangeError|SyntaxError|RuntimeError|CompileError|SecurityError|NetworkError)$/.test(kind))kind='Error';
      var why=/memory|alloc/i.test(String(e&&e.message))?'нехватка памяти':/json/i.test(String(e&&e.message))?'ответ MediaInfo не разобран':'сбой анализатора';
      finish(false,reason||e&&e.diagnostic||kind+' · '+why);}).then(function(){if(engine)try{engine.close();}catch(ignore){}});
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
    controls.resume.text(point?'Открыть в Infuse с '+(/^Примерно/.test(point.title)?'≈ ':'')+stamp(point.sec):'Открыть по времени');
  }
  function show(key){
    if(key==='technical')return inspectFile(el,host,controls.technical,panel);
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
      return chooseTime(manual,0,0);
    }
  }
  function button(label,key){
    var direct=key==='infuse'||key==='resume';
    var btn=$('<div class="selector lqc-report-action'+(direct?' lqc-infuse':'')+'">').css({'padding':'.45em .65em','margin-top':'.35em','border-radius':'.3em','background':'rgba(255,255,255,.10)','line-height':'1.4','font-size':'.9em'}).text(direct?label:label+'  ›');
    if(key==='resume')btn.on('hover:long',function(e){if(e&&e.stopPropagation)e.stopPropagation();show('minute');});
    btn.on('hover:enter',function(e){if(e&&e.stopPropagation)e.stopPropagation();show(key);});
    return btn;
  }
  controls.infuse=button('Открыть в Infuse','infuse');
  controls.resume=button('','resume');
  controls.technical=button('Технические данные','technical');
  panel.after(controls.infuse);
  controls.infuse.after(controls.resume);
  controls.resume.after(controls.technical);
  resumeRows.push(refresh);
  capture(recent());
  refresh();
  controls.refresh=refresh;
  controls.infuse.on('hover:focus.lqcResume',refresh);
  item.on('hover:focus.lqcResume',refresh);
  panel.data('lqcControls',controls);

  return controls;
}
  function applyReport(panel,report){
  panel.data('lqcReport',report);
  var controls=panel.data('lqcControls');
  if(controls&&controls.refresh)controls.refresh();
}
  function detail(panel,r,err){
    var v=r.v,atmosText='';
    function row(t){atmosText=t;}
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
      {rating:r.videoRating,title:'Оценка видео: '+(v.rate&&v.rate.src==='выборка'?'≈ ':'')+(r.videoRating.score?r.videoRating.score+'/5':'—'),subtitle:!v.rate?'Нет отдельного битрейта видео':r.vline},
      {rating:r.audioRating,title:'Оценка русского звука: '+(r.audioRating.score?r.audioRating.score+'/5':'—'),subtitle:r.ru.length?r.aline+' · '+r.audioRating.reason:r.audioRating.reason},
      {title:'Шкала звука',subtitle:'5 — многоканальный звук без потерь или Dolby Plus Atmos. 4 — высокий битрейт или 3–5 каналов без потерь. 3 — прочий объёмный звук, 2 — стерео, 1 — моно.'},
      {title:'Как читать оценки',subtitle:'5 — максимальный технический потенциал; 1 — минимальный; серый — нет оценки. Оценка ориентировочная, не измеряет качество мастеринга. Настроено для Sony 4K + Canton + Apple TV/Infuse.'},
      {title:'Разрешение и кодек',subtitle:v.res+' · '+(v.w&&v.h?v.w+'×'+v.h:'размер ?')+' · '+v.codec+(v.profile?' / '+v.profile:'')+' · '+(v.depth?v.depth+' бит':'глубина ?')},
      {title:'HDR и частота кадров',subtitle:v.hdr.join(' / ')+' · '+(v.fps?v.fps.toFixed(3)+' кадр/с':'fps ?')},
      {title:'Битрейт видео',subtitle:(v.rate&&v.rate.src==='выборка'?'≈ ':'')+C.fmtRate(v.rate,true)+(v.rate?' · '+v.rate.src:'')},
      {title:'Контейнер и общий битрейт',subtitle:(r.format||'?')+' · '+(r.total?C.fmtRate({value:r.total},true)+(r.estimated?' (расчёт)':r.totalMI?' (MediaInfo)':' (общий)'):'битрейт ?')},
      {title:'Цвет и развёртка',subtitle:[v.prim,v.matrix,v.transfer].map(function(x){return x||'?';}).join(' / ')+' · '+(v.field||'?')},
      {title:'Видеопотоков: '+r.count,subtitle:'В сводке показан основной поток'},
      {title:'Русских дорожек: '+r.ru.length,subtitle:r.hints.length?'Предположительно русских: '+r.hints.length:'Язык по метаданным'}
    ];
    technical.push({title:atmosText});
    if(r.ru[0]&&/TrueHD Atmos|DTS:X/.test(r.ru[0].codec))technical.push({title:'Infuse · многоканальный PCM',subtitle:'Объектные эффекты этой русской дорожки не передаются'});
    r.warnings.forEach(function(a){technical.push({title:'Несоответствие',subtitle:a});});
    r.notes.forEach(function(a){technical.push({title:'Уточнение',subtitle:a});});
    technical.push({title:'Ограничения анализа',subtitle:'* Битрейт по тегу, не измерен. HDR10+ может не обнаружиться. Источник, апскейл и качество сведения не доказаны.'});
    var result=C.systemRating(r,r.speed);
    function ratingRow(name,obj){
      return {title:name+' · '+(obj.score?String(obj.score).replace('.',',')+'/5':'—'),subtitle:obj.reason,rating:obj};
    }
    technical.splice(technical.length-1,0,{title:'Как рассчитан итог',subtitle:'Видео 50%, русский звук 25%, скорость 25%. При запасе ниже 1×, 1,3× и 1,6× максимум 2, 3 и 4 балла.'},
      {title:'Скорость · ориентир 88,6 Мбит/с',subtitle:'Проба до 12 МиБ с учётом ожидания. Пики и раздающие влияют на паузы. Без пробы используем прошлый замер.'},
      {title:'Sony 4K · Apple TV · Infuse · Canton',subtitle:'DV 5 и 8.1 учитываются при совместимости. Реальный режим проверь на Sony. 7.1 не получает бонуса за число каналов.'});
    applyReport(panel,{checked:r,audio:all,technical:technical,retrySpeed:r.speed&&r.speed.failed,
      summary:[ratingRow('Для твоей системы',result.overall)],
      network:[ratingRow('Запас скорости',result.net),{title:r.dv.label,subtitle:'По метаданным файла · вывод HDMI не проверен'}]});
  }

  function title(el){return el.Title||el.title||el.name||el.filename||'';}
  function reset(newMode){
    stopMI();resumeRows=[];epoch++;mode=newMode;
    listToken={};listTitles=[];
  }
  function mount(e){
    var el=e.element||{},item=$(e.item);
    if(!item.length||item.data('lqc2'))return;
    item.data('lqc2',true);
    var panel=$('<div class="lqc2">').css('display','none');
    panel.data('lqcSource',{h:hashOf(el,linkOf(el)),id:Number(el.id),multi:!!(e.items&&e.items.length>1)});
    item.after(panel);
    mountReportActions(panel,item,$,L,reportMenu,el,currentMovie(e));
  }
  function init(){if(installed)return;installed=true;watchReturn();
    $('<style>').text('.lqc-infuse:before{content:"";display:inline-block;width:1.24em;height:1.24em;vertical-align:-.25em;margin-right:.45em;border-radius:24%;background:url("https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/69/38/3e/69383e25-74c5-c9e0-40e3-b08c13ed93ce/Placeholder.mill/200x200Icon.ApSiOS01-75.webp") center/contain no-repeat}.lqc-report-action.focus{background:rgba(255,255,255,.27)!important;outline:2px solid rgba(255,255,255,.9);outline-offset:-2px}').appendTo('head');
    L.Listener.follow('torrent',function(e){
      if(!e)return;
      if(e.type==='list_close'||e.type==='close'){
        visible=[];if(expireBrief)root.clearTimeout(expireBrief.timer);expireBrief=null;
      }
      if(e.type==='render')try{listRender(e);}catch(ignore){}
    });
    L.Listener.follow('torrent_file',function(e){
      if(!e)return;
      if(e.type==='list_open')reset('file');
      if(e.type==='render'){if(mode!=='file')reset('file');mount(e);}
      if(e.type==='onenter')stopMI();
      if(e.type==='list_close'){infuseRequested=false;reset('idle');}
    });
  }
  if(root.appready)init();else L.Listener.follow('app',function(e){if(e.type==='ready')init();});
})(root,core);
})(typeof window!=='undefined'?window:null);
