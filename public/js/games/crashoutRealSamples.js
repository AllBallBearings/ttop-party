// All recordings are local CC0 material; see assets/crashout/audio/README.md.
const base = new URL('../../assets/crashout/audio/', import.meta.url);
const caches = new WeakMap();
const names = ['motor0','motor1','motor2','motor3','road','skid','metal','metal2','metal3','stone','stone2','glass','scrape','blast','rush','shift','city','fire'];
export function loadRealCrashoutBank(ctx) {
  if (caches.has(ctx)) return caches.get(ctx);
  const request = Promise.all(names.map(async key => {
    const response = await fetch(new URL(key+'.mp3',base));
    if (!response.ok) throw new Error('Crashout recording unavailable: '+key);
    return [key, await ctx.decodeAudioData(await response.arrayBuffer())];
  })).then(entries => {
    const b = Object.fromEntries(entries);
    return {...b,motor:[b.motor0,b.motor1,b.motor2,b.motor3],
      metal:[b.metal,b.metal2,b.metal3],stone:[b.stone,b.stone2]};
  });
  caches.set(ctx,request);
  request.catch(()=>{if(caches.get(ctx)===request)caches.delete(ctx);});
  return request;
}
