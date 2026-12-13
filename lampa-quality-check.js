/* Lampa Quality Check v0.1.1 — local TorrServer /ffp only. */
(function (root) {
  'use strict';
  var UNKNOWN = 'Не подтверждено';
  function number(v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)) && Number(v)>0 ? Number(v) : null; }
  function known(v) { return typeof v === 'string' && v && !/^(unknown|unspecified|n\/a|reserved)$/i.test(v) ? v : null; }
  function fps(v) { var s = String(v || '').split('/'); return s.length === 2 ? (number(s[0]) && number(s[1]) ? Number(s[0])/Number(s[1]) : null) : number(v); }
  function rate(v) { return number(v) ? (Number(v)/1000000).toFixed(2)+' Мбит/с' : UNKNOWN; }
  function normalize(raw) {
    if (typeof raw === 'string') { try { raw=JSON.parse(raw); } catch(e) { return null; } }
    var m=raw && raw.response && raw.response.metadata ? raw.response.metadata : raw;
    if (typeof m === 'string') { try { m=JSON.parse(m); } catch(e) { return null; } }
    return m && Array.isArray(m.streams) ? m : null;
  }
  function depth(v) {
    var n=number(v.bits_per_raw_sample); if(n) return n;
    var p=String(v.pix_fmt || '').toLowerCase(), m=p.match(/p(9|10|12|14|16)(?:le|be)?$/);
    if(m) return Number(m[1]);
    m=p.match(/^p[024](10|12|16)(?:le|be)?$/); if(m) return Number(m[1]);
    if(/^(yuvj?(420|422|444|440|411|410)p|nv12|nv21|rgb24|bgr24|rgba|bgra|gray|yuyv422|uyvy422)$/.test(p)) return 8;
    return null;
  }
  function analyze(raw, declared) {
    var m=normalize(raw); if(!m) return null;
    var vs=m.streams.filter(function(v){return v && v.codec_type==='video' && !(v.disposition && Number(v.disposition.attached_pic));});
    if(!vs.length) return null;
    var v=vs.filter(function(s){return s.disposition && Number(s.disposition['default']);})[0] || vs[0];
    var d=depth(v), w=number(v.width), h=number(v.height), transfer=known(v.color_transfer), prim=known(v.color_primaries), matrix=known(v.color_space);
    var side=Array.isArray(v.side_data_list)?v.side_data_list:[], dv=null, h10plus=false, mastering=false, cll=false;
    side.forEach(function(s){if(!s)return;var t=String(s.side_data_type||'');
      if(/dovi configuration|dolby vision|dovi rpu/i.test(t)) dv=s;
      if(/hdr10\+|smpte\s*2094[- ]?40|smpte2094[- ]?40/i.test(t)) h10plus=true;
      if(/mastering display/i.test(t)) mastering=true;
      if(/content light level/i.test(t)) cll=true;
    });
    var pq=transfer==='smpte2084', hlg=transfer==='arib-std-b67';
    var dvProfile=dv?number(dv.dv_profile):null, dvCompat=dv?number(dv.dv_bl_signal_compatibility_id):null;
    var dvHdr10=dvProfile===8 && dvCompat===1;
    var hdr10=pq && prim==='bt2020' && d===10 && !dv;
    var f=fps(v.avg_frame_rate)||fps(v.r_frame_rate), vb=number(v.bit_rate), tags=v.tags||{}, tagBps=number(tags.BPS||tags['BPS-eng']);
    var total=number((m.format||{}).bit_rate), fmt=m.format||{}, estimated=!total&&number(fmt.size)&&number(fmt.duration)?Number(fmt.size)*8/Number(fmt.duration):null;
    var rows=[['Разрешение',w&&h?w+' × '+h:UNKNOWN],['Кодек',known(v.codec_name)?v.codec_name.toUpperCase()+(known(v.profile)?' / '+v.profile:''):UNKNOWN],['Глубина цвета',d?d+' бит':UNKNOWN],['Частота кадров',f?f.toFixed(3)+' кадр/с':UNKNOWN],['Битрейт видео (FFprobe)',vb?rate(vb):tagBps?rate(tagBps)+' (тег файла, не измерен)':UNKNOWN],['Битрейт контейнера',total?rate(total):estimated?'~ '+rate(estimated)+' (расчёт по размеру/длительности)':UNKNOWN],['Цветовые параметры',[prim,matrix,transfer].map(function(x){return x||UNKNOWN;}).join(' / ')],['HDR-сигнал',pq?'PQ (HDR)':hlg?'HLG':transfer?'Передаточная функция: '+transfer:UNKNOWN],['HDR10',dvHdr10?'Совместимый базовый слой (Dolby Vision 8.1)':hdr10?'Сигнал совместим с HDR10'+(mastering?' / mastering metadata':'')+(cll?' / MaxCLL metadata':''):UNKNOWN],['HDR10+',h10plus?'Обнаружены метаданные HDR10+':'Не обнаружено при текущем анализе'],['Dolby Vision',dv?'Обнаружены метаданные'+(number(dv.dv_profile)?' / профиль '+(dvHdr10?'8.1':dvProfile===8&&dvCompat===4?'8.4':dvProfile===8&&dvCompat===2?'8.2':dv.dv_profile)+(number(dv.dv_bl_signal_compatibility_id)?' (BL compatibility ID '+dv.dv_bl_signal_compatibility_id+')':''):''):UNKNOWN]];
    var title=String(declared||''), warnings=[], notes=[];
    if(/\b(2160p|4k|uhd)\b/i.test(title)&&w&&h&&Math.max(w,h)< 3800) warnings.push('Заявлено 4K/UHD, но размеры кадра ниже обычного 4K: '+w+' × '+h+'.');
    if(/\b(hevc|h[. ]?265|x265)\b/i.test(title)&&known(v.codec_name)&&v.codec_name!=='hevc') warnings.push('Заявлен HEVC, фактический кодек: '+v.codec_name+'.');
    if(/\b(10[ -]?bit|main[ -]?10)\b/i.test(title)&&d&&d!==10) warnings.push('Заявлено 10 бит, обнаружено '+d+' бит.');
    if(/dolby[ ._-]*vision|\b(dovi|dv)\b/i.test(title)&&!dv) notes.push('Заявлен Dolby Vision, но FFprobe его не подтвердил.');
    if(/hdr10\+/i.test(title)&&!h10plus) notes.push('Заявлен HDR10+, но FFprobe его не подтвердил.');
    if(/\bhdr(?:10)?\b/i.test(title)&&!pq&&!hlg&&!dv&&!h10plus) notes.push('Заявлен HDR, но FFprobe его не подтвердил.');
    if(/web[ ._-]*dl|remux|blu[ ._-]*ray/i.test(title)) notes.push('Источник WEB-DL/Blu-ray/Remux по метаданным доказать нельзя.');
    return {rows:rows,warnings:warnings,notes:notes};
  }
  if(typeof module==='object'&&module.exports){module.exports={analyze:analyze,normalize:normalize,depth:depth};return;}
  if(!root || root.lampa_quality_check_loaded) return;
  root.lampa_quality_check_loaded=true;
  var L=root.Lampa, $=root.jQuery||root.$, installed=false, active=false, generation=0, cache={}, pending=false;
  if(!L||!$) return;
  function get(k,def){return L.Storage.get(k,def);}
  function field(k){return typeof L.Storage.field==='function'?L.Storage.field(k):get(k,'');}
  function base(){var a=get('torrserver_url',''), b=get('torrserver_url_two',''), u=String((field('torrserver_use_link')==='two'?(b||a):(a||b))||'').trim();
    if(!u) return ''; if(!/^https?:\/\//i.test(u))u='http://'+u;return u.replace(/\/+$/,'');}
  function auth(){var v=field('torrserver_auth'); if(v!==true&&v!=='true'&&v!=='1'&&v!==1)return '';
    var p=typeof L.Storage.value==='function'?L.Storage.value('torrserver_password',''):get('torrserver_password','');
    try{return 'Basic '+root.btoa(unescape(encodeURIComponent(get('torrserver_login','')+':'+p)));}catch(e){return '';}}
  function probe(el,cb){var hash=String(el.torrent_hash||''), id=number(el.id), host=base();
    if(!host||!/^https?:\/\//i.test(host))return cb(null,'Адрес TorrServer не найден.');
    if(!/^[a-f0-9]{40}$/i.test(hash)||!id||id%1!==0)return cb(null,'Нет подтверждённого хеша или номера файла.');
    var url=host+'/ffp/'+hash+'/'+id, hit=cache[url];
    if(hit&&Date.now()-hit.time<600000)return cb(hit.data,'');
    var opts={dataType:'text'}, token=auth(); if(token)opts.headers={Authorization:token};
    var done=false; function finish(data,error){if(done)return;done=true;cb(data,error);}
    try{var req=new L.Reguest();req.timeout(30000);
      req['native'](url,function(raw){var m=normalize(raw);if(m&&m.streams.length){cache[url]={time:Date.now(),data:m};finish(m,'');}else finish(null,'TorrServer не вернул данные FFprobe.');},function(err){finish(null,'FFprobe недоступен или анализ не завершён'+(err&&err.status?' (HTTP '+err.status+')':'')+'.');},false,opts);
    }catch(e){finish(null,'Не удалось выполнить запрос к TorrServer.');}}
  function render(panel,result,error){panel.empty();panel.append($('<div>').css({'font-weight':'bold','margin-bottom':'.45em'}).text('Quality Check v0.1.1 · FFprobe TorrServer'));
    if(!result){panel.append($('<div>').text(error||'Видеопоток не найден.'));return;}
    result.rows.forEach(function(r){panel.append($('<div>').text(r[0]+': '+r[1]));});
    result.warnings.forEach(function(s){panel.append($('<div>').css('color','#ffb266').text('Несоответствие: '+s));});
    result.notes.forEach(function(s){panel.append($('<div>').css('opacity','.8').text(s));});
    panel.append($('<div>').css({'opacity':'.65','margin-top':'.5em'}).text('Не доказывает исходное 4K, отсутствие апскейла или подлинность HDR.'));
  }
  function mount(data){var el=data.element||{}, item=$(data.item);if(!item.length||item.data('lqc-mounted'))return;item.data('lqc-mounted',true);
    var panel=$('<div class="lqc-panel">').css({'padding':'.7em','margin':'.35em 0','background':'rgba(0,0,0,.24)','font-size':'.82em','line-height':'1.4'}).hide();item.after(panel);
    var ran=false, gen=generation;
    function run(){if(!active||gen!==generation||ran||pending)return;ran=true;pending=true;panel.show().text('Quality Check: анализ файла…');
      probe(el,function(m,error){pending=false;if(!active||gen!==generation)return;ran=!!m;render(panel,analyze(m,el.title||el.name||el.filename||''),error);});}
    item.on('hover:focus',run);if(data.items&&data.items.length===1){root.setTimeout(run,0);}
  }
  function init(){if(installed)return;installed=true;L.Listener.follow('torrent_file',function(e){if(!e)return;if(e.type==='list_open'){active=true;generation++;}else if(e.type==='list_close'){active=false;generation++;}else if(e.type==='render'&&active){mount(e);}});}
  if(root.appready)init();else L.Listener.follow('app',function(e){if(e.type==='ready')init();});
})(typeof window!=='undefined'?window:null);
