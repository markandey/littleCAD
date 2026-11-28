import {BufferAttribute, BufferGeometry, Mesh, Vector3} from 'three';

const maxTriangles = 300000;
export const maxFileBytes = 64 * 1024 * 1024;
const invalid = () => new Error('Choose a complete binary or ASCII STL file.');
function checkCount(count) {
  if (!count) throw invalid();
  if (count > maxTriangles) throw Error('Simplify this STL to 300,000 triangles or fewer before importing.');
}

function asciiPositions(bytes) {
  const text = new TextDecoder().decode(bytes).trim();
  if (!/^solid\b/i.test(text) || !/\bendsolid\b[^\r\n]*$/i.test(text)) throw invalid();
  const count = (text.match(/\bfacet\s+normal\b/gi) || []).length;
  checkCount(count);
  const positions = new Float32Array(count * 9);
  const number = '([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?)';
  const triple = [number,number,number].join('\\s+');
  const vertex = '\\s+vertex\\s+' + triple;
  const facet = new RegExp('facet\\s+normal\\s+' + triple + '\\s+outer\\s+loop' + vertex.repeat(3) + '\\s+endloop\\s+endfacet\\b','iy');
  const boundary = /(?:end)?solid\b[^\r\n]*/iy;
  const whitespace = /\s+/y;
  let offset = 0, index = 0;
  while (offset < text.length) {
    whitespace.lastIndex = boundary.lastIndex = facet.lastIndex = offset;
    if (whitespace.test(text)) offset = whitespace.lastIndex;
    else if (boundary.test(text)) offset = boundary.lastIndex;
    else {
      const match = facet.exec(text);
      if (!match || index + 9 > positions.length) throw invalid();
      for (let i = 4; i <= 12; i++) positions[index++] = Number(match[i]);
      offset = facet.lastIndex;
    }
  }
  if (index !== positions.length) throw invalid();
  return positions;
}

export function importSTL(buffer, filename) {
  if (buffer.byteLength > maxFileBytes) throw Error('Choose an STL smaller than 64 MiB.');
  const view = new DataView(buffer);
  const count = view.byteLength >= 84 ? view.getUint32(80,true) : 0;
  let positions;
  if (84 + 50 * count === view.byteLength) {
    checkCount(count);
    positions = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) {
      const start = 84 + 50 * t + 12;
      for (let i = 0; i < 9; i++) positions[9*t+i] = view.getFloat32(start+4*i,true);
    }
  } else positions = asciiPositions(buffer);
  if (!positions.every(Number.isFinite)) throw Error('The STL contains invalid coordinates.');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(positions,3));
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new Vector3());
  const height = geometry.boundingBox.max.z - geometry.boundingBox.min.z;
  geometry.translate(-center.x,-center.y,-center.z);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry);
  mesh.userData = {name:filename.replace(/\.stl$/i,'').trim() || 'Imported STL',importedSTL:true,hole:false};
  mesh.position.z = height / 2;
  return mesh;
}
