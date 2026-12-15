(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.PokecaLotteryIdentityCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  function clean(value=''){
    return String(value||'').normalize('NFKC').toLowerCase()
      .replace(/https?:\/\/[^\s]+/g,'')
      .replace(/[\s　「」『』【】［］\[\]()（）・･\-‐‑‒–—―_]/g,'')
      .trim();
  }
  function normalizeHttpUrl(value=''){
    const text=String(value||'').trim();
    if(!text)return '';
    if(!/^https?:\/\//i.test(text))return '';
    try{
      const url=new URL(text);
      const host=url.hostname.toLowerCase();
      const livePocketSlug=url.pathname.match(/^\/e\/([A-Za-z0-9_-]+)/)?.[1]||'';
      if(livePocketSlug&&/(^|\.)livepocket\.jp$/i.test(host))return `https://livepocket.jp/e/${livePocketSlug}`;
      const googleFormId=(host==='docs.google.com'||host==='forms.google.com')
        ?(url.pathname.match(/^\/forms\/d\/(?:e\/)?([^/]+)\/(?:viewform|formResponse)\/?$/i)?.[1]||'')
        :'';
      if(googleFormId)return `https://docs.google.com/forms/d/e/${googleFormId}/viewform`;
      if(host==='forms.gle'){
        url.hash='';url.search='';url.pathname=url.pathname.replace(/\/+$/,'');
        return url.pathname&&url.pathname!=='/'?`https://forms.gle${url.pathname}`:'';
      }
      for(const key of [...url.searchParams.keys()]){
        if(/^utm_|^(ref|source|from|fbclid|gclid)$/i.test(key))url.searchParams.delete(key);
      }
      url.hash='';url.hostname=host;
      return `${url.origin}${url.pathname}${url.search}`.replace(/\/$/,'');
    }catch{return text;}
  }
  function applicationUrl(item={}){
    return normalizeHttpUrl(item.url||'')||normalizeHttpUrl(item.appUrl||'')||normalizeHttpUrl(item.fallbackUrl||'')||'';
  }
  function legacyProductKey(value=''){
    return clean(value).replace(/全?9種類?/g,'9種').replace(/9種セット|9種/g,'9種');
  }
  function productKey(item={}){
    const key=legacyProductKey(item.product);
    if(key==='拡張パック30thcelebrationbox')return '拡張パック30thcelebration';
    // The manual and catalog labels refer to the same verified LivePocket ticket.
    if(applicationUrl(item)==='https://livepocket.jp/e/al4pv'&&
       item.applyStartDate==='2026-12-12'&&item.applyEndDate==='2026-12-20'&&
       key==='ポケモンカードゲームmega30thcelebration')return '拡張パック30thcelebration';
    // This campaign contains three distinct 30-pack sets. The public catalog
    // strips the package suffix while the editor keeps the official label.
    if(applicationUrl(item)==='https://aeonretail.com/Page/k-lottery_pokemon_set.aspx'&&
       item.applyStartDate==='2026-12-08'&&item.applyEndDate==='2026-12-09'&&
       /^拡張パック(?:ムニキスゼロ|ニンジャスピナー|ハドウシーカー)30パックセット$/.test(key)){
      return key.replace(/30パックセット$/,'');
    }
    // This particular vendor notice is for the deck build BOX, not the expansion pack.
    if(applicationUrl(item)==='https://www.gangi.co.jp/blog/drawsale-726'&&
       (key==='拡張パックステラミラクル'||key==='ステラミラクル'))return 'デッキビルドboxステラミラクル';
    return key;
  }
  function variantKey(item={},legacy=false){
    const shop=clean(item.shop||'');
    const product=legacy?legacyProductKey(item.product):productKey(item);
    const start=String(item.applyStartDate||'').trim();
    const deadline=String(item.applyEndDate||item.deadline||'').trim();
    return [shop,product,start,deadline].join('|');
  }
  function identity(item={},legacy=false){
    const url=applicationUrl(item);
    const variant=variantKey(item,legacy);
    if(url){
      const product=legacy?legacyProductKey(item.product):productKey(item);
      const start=String(item.applyStartDate||'').trim();
      const end=String(item.applyEndDate||item.deadline||'').trim();
      return `url:${url}|product:${product}|window:${start}|${end}`;
    }
    const external=String(item.externalId||item.remoteId||'').trim();
    if(external&&!/^https?:\/\//i.test(external))return `external:${external}|variant:${variant}`;
    return `fallback:${variant}`;
  }
  function legacyIdentity(item={}){return identity(item,true);}
  function same(a={},b={}){return identity(a)===identity(b);}
  return {clean,normalizeHttpUrl,applicationUrl,variantKey,identity,legacyIdentity,same};
});

