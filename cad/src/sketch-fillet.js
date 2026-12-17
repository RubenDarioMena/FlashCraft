// A fillet tangent to two straight sides scales about their virtual corner.
// Keep the rest of the connected contour in place without adding constraints.
export function filletHandle(data, glyph) {
  const dim = data.constraints.find(k => k.id === glyph.id && k.type === 'radius');
  if (!dim || glyph.driven) return;
  const arc = data.curves[dim.c];
  if (arc?.type !== 'arc' || arc.link || !arc.radius) return;
  const sides = data.constraints.filter(k => k.type === 'tangent' && [k.a,k.b].includes(dim.c))
    .map(k => data.curves[k.a === dim.c ? k.b : k.a]).filter(c => c?.type === 'line');
  const ends = [arc.start,arc.end].map(id => {
    const line = sides.find(l => l.start === id || l.end === id);
    if (!line) return;
    return line.start === id ? line.end_at : line.start_at;
  });
  if (ends.some(p => !p)) return;
  const [a,b] = [arc.start_at,arc.end_at];
  const u = ends[0].map((x,i) => x-a[i]), v = ends[1].map((x,i) => x-b[i]);
  const cross = (p,q) => p[0]*q[1]-p[1]*q[0];
  const det = cross(u,v);
  if (Math.abs(det)<1e-9) return;
  const t = cross(b.map((x,i) => x-a[i]),v)/det;
  const corner = a.map((x,i) => x+t*u[i]);
  const distance = p => Math.hypot(p[0]-corner[0],p[1]-corner[1]);
  const limit = arc.radius*Math.min(distance(ends[0])/distance(a),distance(ends[1])/distance(b));
  if (!Number.isFinite(limit) || limit<=arc.radius) return;

  const moving = new Set([arc.start,arc.end,arc.center]);
  const contour = new Set(moving);
  const adjacent = new Map();
  for (const c of data.curves) {
    if (c.link || c.construction) continue;
    const ids = [c.start,c.end,c.center].filter(Boolean);
    for (const id of ids) {
      if (!adjacent.has(id)) adjacent.set(id,[]);
      adjacent.get(id).push(...ids);
    }
  }
  for (const id of contour) for (const other of adjacent.get(id) ?? []) contour.add(other);
  const points = data.points.filter(p => contour.has(p.id) && !p.fixed && !p.link);
  const scale = (p,r) => p.map((x,i) => corner[i]+(x-corner[i])*r/arc.radius);
  const moves = r => points.map(p => ({point:p.id,to:moving.has(p.id) ? scale(p.at,r) : p.at}));
  function preview(radius) {
    const curves = data.curves.map(c => {
      if (c !== arc && !sides.includes(c)) return c;
      const next = {...c};
      if (c === arc) next.radius = radius;
      for (const key of ['start','end','center']) {
        if (moving.has(c[key])) next[key+'_at'] = scale(c[key+'_at'],radius);
      }
      return next;
    });
    return {...data,curves,points:data.points.map(p => moving.has(p.id) ? {...p,at:scale(p.at,radius)} : p)};
  }
  return {moves,preview,limit};
}

export async function changeFillet(cad, handle, name, expression, radius) {
  if (!(radius>0 && radius<handle.limit-1e-6)) throw Error('El radio debe caber entre las esquinas');
  const {checkpoint} = await cad.query('edit.checkpoint');
  try {
    const [change,result] = await cad.edit([
      ['parameters.change',{name,expression}],
      ['sketch.move_points',{moves:handle.moves(radius)}],
    ]);
    if (change.errors?.length || !result.sketch.solved || result.moved.some(p => !p.reached))
      throw Error('Las restricciones impiden cambiar el radio sin mover los lados');
    await cad.query('edit.restore_checkpoint',{checkpoint,forget:true});
  } catch (error) {
    await cad.run('edit.restore_checkpoint',{checkpoint});
    throw error;
  }
}
