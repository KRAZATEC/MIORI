export function bindings(nodes, parts, parameters, W, H) {
  return function bind(s, count) {
    const opacities = [],
      orders = [];
    const set = (name, values) => s.set(name, values);
    const band = [],
      indices = [],
      keyBegin = [],
      keyCount = [],
      starts = [],
      positions = [];
    for (const g of nodes) {
      band.push(indices.length);
      indices.push(...g.drivers);
      keyBegin.push(starts.length);
      keyCount.push(2 ** g.drivers.length);
      for (let k = 0; k < 2 ** g.drivers.length; k++) {
        starts.push(positions.length);
        opacities.push(g.alpha ? g.alpha(k) : 1);
        orders.push(g.order ?? 500);
        for (const v of g.mesh.vertices) {
          let x = v.x,
            y = v.y;
          for (let j = 0; j < g.drivers.length; j++) {
            const i = g.drivers[j],
              delta = v.d[i];
            if (!delta) continue;
            const p = parameters[i],
              t = ((k & (1 << j) ? p.max : p.min) - p.default) / p.max;
            x += delta[0] * t;
            y += delta[1] * t;
          }
          if (g.pose) [x, y] = g.pose(v, k);
          positions.push((x - W / 2) / H, (y - H / 2) / H);
        }
      }
    }
    count[9] = starts.length;
    count[10] = positions.length;
    count[11] = indices.length;
    count[13] = parameters.length;
    count[14] = parameters.length * 2;
    set("art_mesh.keyform_begin_indices", keyBegin);
    set("art_mesh.keyform_counts", keyCount);
    set("art_mesh_keyform.opacities", opacities);
    set("art_mesh_keyform.draw_orders", orders);
    set("art_mesh_keyform.keyform_position_begin_indices", starts);
    set("keyform_position.xys", positions);
    set("keyform_binding_band.begin_indices", [...band, ...parts.map(() => 0)]);
    set("keyform_binding_band.counts", [
      ...nodes.map((g) => g.drivers.length),
      ...parts.map(() => 0),
    ]);
    set("keyform_binding_index.indices", indices);
    set(
      "parameter.keyform_binding_begin_indices",
      parameters.map((p, i) => i),
    );
    set(
      "parameter.keyform_binding_counts",
      parameters.map(() => 1),
    );
    set(
      "keyform_binding.keys_begin_indices",
      parameters.map((p, i) => i * 2),
    );
    set(
      "keyform_binding.keys_counts",
      parameters.map(() => 2),
    );
    set(
      "keys.values",
      parameters.flatMap((p) => [p.min, p.max]),
    );
    console.log(
      "Meshes, forms, coordinates",
      nodes.length,
      starts.length,
      positions.length,
    );
  };
}
