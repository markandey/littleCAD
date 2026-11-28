import {Box3, BoxGeometry, EdgesGeometry, LineBasicMaterial, LineSegments} from 'three';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';

export function createSelectionOutline(object, svgRenderer, mode = 'translate') {
  const cube = new BoxGeometry();
  const edges = new EdgesGeometry(cube);
  cube.dispose();
  const style = {color: 0x477bbf, transparent: true, opacity: .65, linewidth: mode === 'rotate' ? 1 : 1.25, depthTest: false, depthWrite: false, toneMapped: false};
  let outline;
  if (svgRenderer) {
    outline = new LineSegments(edges, new LineBasicMaterial(style));
  } else {
    // Native WebGL lines are commonly limited to one pixel. Expand the
    // segments in screen space so zoom never changes the stroke width.
    const geometry = new LineSegmentsGeometry().fromEdgesGeometry(edges);
    edges.dispose();
    outline = new LineSegments2(geometry, new LineMaterial(style));
  }
  outline.renderOrder = 10;
  const bounds = new Box3();
  outline.update = () => {
    bounds.setFromObject(object);
    outline.visible = !bounds.isEmpty();
    bounds.getCenter(outline.position);
    bounds.getSize(outline.scale);
  };
  outline.update();
  return outline;
}
