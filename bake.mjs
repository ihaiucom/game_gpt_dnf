import { gzipSync } from 'node:zlib';
import { sculpt } from './src/actors.js';

// Pack native geometry buffers without quantizing colours, normals or weights.
// Align every entry for typed array views when decoding directly in the browser.
export function bakeActors() {
  const blocks = [],
    models = {};
  let offset = 0;
  for (const kind of ['hero', 'dummy', 'guard', 'rogue', 'knight', 'mage', 'boss']) {
    const { geometry, joints } = sculpt(kind);
    const attributes = [];
    for (const [name, a] of Object.entries({ ...geometry.attributes, index: geometry.index })) {
      const { array, itemSize } = a;
      attributes.push([name, itemSize, array.constructor.name, offset, array.length]);
      const pad = (4 - (array.byteLength % 4)) % 4;
      blocks.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength), Buffer.alloc(pad));
      offset += array.byteLength + pad;
    }
    models[kind] = { joints: joints.map(({ name, parent, offset }) => ({ name, parent, offset })), attributes };
    geometry.dispose();
  }
  return { models, binary: gzipSync(Buffer.concat(blocks)).toString('base64') };
}
