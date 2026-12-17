// The kernel lists parent curves only once, even if a boundary uses two
// disjoint pieces of the same curve. Recover bounded faces from the drawing.
const cache = new WeakMap();
const cross = ([x,y],[u,v]) => x*v-y*u;
const diff = (a,b) => [a[0]-b[0],a[1]-b[1]];
const signature = ids => [...new Set(ids)].sort().join(',');
const key = p => p.map(v => Math.round(v*1e6)).join(',');

// Include exact contact points even when a line ends between arc samples.
function sampled(c, sample, endpoints) {
  const pts = sample(c);
  if (!['arc','circle'].includes(c.type)) return pts;
  const angle = ([x,y]) => Math.atan2(y-c.center_at[1],x-c.center_at[0]);
  const start = angle(pts[0]);
  const tau = 2*Math.PI;
  const offset = p => (angle(p)-start+tau)%tau;
  const end = c.type==='circle' ? tau : offset(pts.at(-1));
  const extra = endpoints.filter(p=>Math.abs(Math.hypot(...diff(p,c.center_at))-c.radius)<1e-7
    && offset(p)>1e-9 && offset(p)<end-1e-9);
  if (!extra.length) return pts;
  return [pts[0], ...pts.slice(1,-1).concat(extra).sort((a,b)=>offset(a)-offset(b)), pts.at(-1)];
}

function faces(data, sample) {
  const used = new Set(data.profiles.flatMap(p=>[p.curves,...(p.holes??[])]).flat());
  const curves = data.curves.filter(c=>used.has(c.id) && !c.construction);
  const endpoints = curves.flatMap(c=>[c.start_at,c.end_at]).filter(Boolean);
  const segments = [];
  for (const c of curves) {
    const pts = sampled(c,sample,endpoints);
    for (let i=1; i<pts.length; i++) {
      const a=pts[i-1], b=pts[i];
      if (key(a)===key(b)) continue;
      segments.push({id:c.id,a,b,d:diff(b,a),cuts:[0,1],
        left:Math.min(a[0],b[0]), right:Math.max(a[0],b[0]),
        low:Math.min(a[1],b[1]), high:Math.max(a[1],b[1])});
    }
  }
  segments.sort((s,t)=>s.left-t.left);
  for (let i=0;i<segments.length;i++) {
    const s=segments[i];
    for (let j=i+1;j<segments.length;j++) {
      const t=segments[j];
      if (t.left>s.right+1e-7) break;
      if (t.low>s.high+1e-7 || t.high<s.low-1e-7) continue;
      const den=cross(s.d,t.d), delta=diff(t.a,s.a);
      if (Math.abs(den)<1e-12) continue;
      const u=cross(delta,t.d)/den, v=cross(delta,s.d)/den;
      if (u< -1e-8 || u>1+1e-8 || v< -1e-8 || v>1+1e-8) continue;
      if (u>0 && u<1) s.cuts.push(u);
      if (v>0 && v<1) t.cuts.push(v);
    }
  }
  const nodes=new Map();
  function node(p) {
    const k=key(p);
    if (!nodes.has(k)) nodes.set(k,{p,edges:[]});
    return nodes.get(k);
  }
  for (const {a,d,cuts,id} of segments) {
    let prev=node(a);
    for (const u of cuts.sort((x,y)=>x-y)) {
      const next=node([a[0]+u*d[0],a[1]+u*d[1]]);
      if (prev===next) continue;
      if (!prev.edges.some(e=>e.to===next)) {
        const angle=Math.atan2(d[1],d[0]);
        const f={id,to:next,angle}, r={id,to:prev,angle:angle>0?angle-Math.PI:angle+Math.PI};
        f.twin=r; r.twin=f;
        prev.edges.push(f); next.edges.push(r);
      }
      prev=next;
    }
  }
  // At each vertex turn clockwise from the reverse edge to keep the face on the left.
  for (const {edges} of nodes.values()) {
    edges.sort((a,b)=>a.angle-b.angle);
    edges.forEach((e,i)=>{ e.twin.next=edges.at(i-1); });
  }
  const result=new Map();
  for (const {edges} of nodes.values()) for (const start of edges) {
    if (start.used) continue;
    const ring=[], ids=[];
    let twiceArea=0,x=0,y=0;
    for (let e=start; !e.used; e=e.next) {
      e.used=true;
      const a=e.twin.to.p,b=e.to.p,w=cross(a,b);
      twiceArea+=w; x+=(a[0]+b[0])*w; y+=(a[1]+b[1])*w;
      ring.push(a); ids.push(e.id);
    }
    if (twiceArea<=1e-10) continue;
    const k=signature(ids);
    if (!result.has(k)) result.set(k,[]);
    result.get(k).push({ring,area:twiceArea/2,cx:x/(3*twiceArea),cy:y/(3*twiceArea)});
  }
  return result;
}

export function profileRings(data, profile, sample) {
  if (!cache.has(data)) cache.set(data,faces(data,sample));
  const byId=cache.get(data);
  const [x,y]=profile.centroid_sketch;
  // Opposite halves of a bisected circle have identical IDs and areas.
  const score=f=>Math.hypot(f.cx-x,f.cy-y)+Math.abs(Math.sqrt(f.area)-Math.sqrt(profile.area_mm2));
  const rings=[];
  for (const ids of [profile.curves,...(profile.holes??[])]) {
    const candidates=byId.get(signature(ids));
    if (!candidates) return []; // Never invent a closing segment across an open chain.
    rings.push(candidates.reduce((a,b)=>score(a)<=score(b)?a:b).ring);
  }
  return rings;
}
