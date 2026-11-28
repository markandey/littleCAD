import {Vector3} from 'three';

const axes = ['X', 'Y', 'Z'];
const dimensions = ['W', 'D', 'H'];

// Sample the actual handles once. Their world matrices then account for the
// camera-facing rotation arcs, local scale axes and constant screen size.
export function createHandleValues(viewport, controls) {
  const gizmo = controls.getHelper().children.find(child => child.isTransformControlsGizmo);
  const samples = {};
  for (const mode of ['translate', 'scale', 'rotate']) {
    samples[mode] = axes.map(axis => {
      const points = [];
      for (const mesh of gizmo.gizmo[mode].children.filter(child => child.name === axis)) {
        const vertices = mesh.geometry.attributes.position;
        const stride = Math.max(1, Math.floor(vertices.count / 32));
        for (let i = 0; i < vertices.count; i += stride) {
          points.push({mesh, point: new Vector3().fromBufferAttribute(vertices, i)});
        }
      }
      return points;
    });
  }
  const nodes = axes.map(axis => {
    const node = document.createElement('span');
    node.className = 'handle-value axis-' + axis;
    node.hidden = true;
    viewport.append(node);
    return node;
  });
  const values = {};
  const origin = new Vector3(), projected = new Vector3();
  return {
    setValues(size, position, rotation, format, units) {
      for (const [i, axis] of axes.entries()) {
        const key = axis.toLowerCase();
        values['scale' + i] = dimensions[i] + ' ' + format(size[key]) + ' ' + units;
        values['translate' + i] = axis + ' ' + format(position[key]) + ' ' + units;
        values['rotate' + i] = axis + ' ' + Number((rotation[key] * 180 / Math.PI).toFixed(3)) + '°';
      }
    },
    update(camera, show, toolbar, interaction=null) {
      const w = viewport.clientWidth, h = viewport.clientHeight, mode = interaction?.mode || controls.mode;
      if (show) controls.object.getWorldPosition(origin).project(camera);
      const occupied = [];
      if (show && !toolbar.hidden) occupied.push([toolbar.offsetLeft, toolbar.offsetTop, toolbar.offsetWidth, toolbar.offsetHeight]);
      nodes.forEach((node, i) => {
        if (!show || (interaction&&!interaction.axis.includes(axes[i])) || origin.z < -1 || origin.z > 1) { node.hidden = true; return; }
        const value = values[mode + i];
        if (node.textContent !== value) node.textContent = value;
        node.hidden = false;
        const width = node.offsetWidth, height = node.offsetHeight;
        if(interaction?.anchor){
          node.style.transform='translate('+Math.max(0,Math.min(w-width,interaction.anchor.x+22))+'px,'+Math.max(0,interaction.anchor.y-22-i*(interaction.axis==='XYZ'?20:0))+'px)';return;
        }
        let best, score = -Infinity;
        for (const {mesh, point} of samples[mode][i]) {
          if (!mesh.visible) continue;
          projected.copy(point).applyMatrix4(mesh.matrixWorld).project(camera);
          const dx = (projected.x - origin.x) * w / 2, dy = (origin.y - projected.y) * h / 2;
          const radius = Math.hypot(dx, dy);
          if (radius < 3 || projected.z < -1 || projected.z > 1) continue;
          const x = (projected.x + 1) * w / 2 + dx / radius * (width / 2 + 5) - width / 2;
          const y = (1 - projected.y) * h / 2 + dy / radius * (height / 2 + 5) - height / 2;
          if (x < 0 || x + width > w || y < 0 || y + height > h) continue;
          let rank = radius + (dx - dy) / radius * 2;
          for (const [ox, oy, ow, oh] of occupied) {
            if (x < ox + ow + 3 && x + width + 3 > ox && y < oy + oh + 3 && y + height + 3 > oy) rank -= 1000;
          }
          if (rank > score) { score = rank; best = [x, y, width, height]; }
        }
        if (!best) { node.hidden = true; return; }
        occupied.push(best);
        node.style.transform = 'translate(' + Math.round(best[0]) + 'px,' + Math.round(best[1]) + 'px)';
      });
    }
  };
}
