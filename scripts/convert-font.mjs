/**
 * Convert the bundled Anton TTF into Three.js typeface data at build time.
 * Run: node scripts/convert-font.mjs
 *
 * Outline conversion is adapted from Three.js TTFLoader (MIT):
 * https://github.com/mrdoob/three/blob/dev/examples/jsm/loaders/TTFLoader.js
 *
 * Copyright © 2010-2026 three.js authors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

const root = new URL('../', import.meta.url);
const input = new URL('public/fonts/Anton-Regular.ttf', root);
const output = new URL('public/fonts/anton-typeface.json', root);
const requiredWords = ['MARKETING', 'SURVEY', 'THINKING', 'DESIGN', 'BUILD', 'PRACTICE'];
const characters = Array.from({ length: 95 }, (_, index) => String.fromCodePoint(index + 32));

const [buffer, fontLicense, threeLicense, opentypeLicense] = await Promise.all([
  readFile(input),
  readFile(new URL('public/fonts/OFL-anton.txt', root), 'utf8'),
  readFile(new URL('node_modules/three/LICENSE', root), 'utf8'),
  readFile(new URL('node_modules/opentype.js/LICENSE', root), 'utf8'),
]);
const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
const sourceFont = opentype.parse(arrayBuffer);
const scale = 100000 / (sourceFont.unitsPerEm * 72);
const scaled = value => Math.round(value * scale);

function convertOutline(commands) {
  const outline = [];
  for (const command of commands) {
    const action = command.type.toLowerCase();
    assert(['m', 'l', 'q', 'c', 'z'].includes(action), `Unsupported outline command: ${command.type}`);
    outline.push(action === 'c' ? 'b' : action);
    // FontLoader expects the endpoint first, followed by the control points.
    for (const [x, y] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) {
      if (command[x] === undefined && command[y] === undefined) continue;
      assert(Number.isFinite(command[x]) && Number.isFinite(command[y]), 'Invalid outline coordinates');
      outline.push(scaled(command[x]), scaled(command[y]));
    }
  }
  return outline.join(' ');
}

const glyphs = {};
for (const character of characters) {
  assert(sourceFont.charToGlyphIndex(character) !== 0, `Anton does not contain ${JSON.stringify(character)}`);
  const glyph = sourceFont.charToGlyph(character);
  const bounds = glyph.getBoundingBox();
  assert(Number.isFinite(glyph.advanceWidth), `Invalid advance width for ${character}`);
  glyphs[character] = {
    ha: scaled(glyph.advanceWidth),
    x_min: Number.isFinite(bounds.x1) ? scaled(bounds.x1) : 0,
    x_max: Number.isFinite(bounds.x2) ? scaled(bounds.x2) : 0,
    o: convertOutline(glyph.path.commands),
  };
}

const data = {
  glyphs,
  familyName: sourceFont.getEnglishName('fontFamily') || 'Anton',
  ascender: scaled(sourceFont.ascender),
  descender: scaled(sourceFont.descender),
  underlinePosition: scaled(sourceFont.tables.post.underlinePosition),
  underlineThickness: scaled(sourceFont.tables.post.underlineThickness),
  boundingBox: Object.fromEntries(['xMin', 'xMax', 'yMin', 'yMax'].map(key => [key, scaled(sourceFont.tables.head[key])])),
  resolution: 1000,
  original_font_information: sourceFont.tables.name,
  source: {
    file: 'Anton-Regular.ttf',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/anton/Anton-Regular.ttf',
    sha256: createHash('sha256').update(buffer).digest('hex'),
    characters: 'Printable ASCII U+0020–U+007E',
    converter: 'scripts/convert-font.mjs',
  },
  licenses: {
    font: { name: 'SIL Open Font License 1.1', text: fontLicense },
    threeConversion: { name: 'MIT', text: threeLicense },
    opentypeParser: { name: 'MIT', text: opentypeLicense },
  },
};

// Validate the serialized representation consumed by the browser, without WebGL.
const json = JSON.stringify(data);
const font = new FontLoader().parse(JSON.parse(json));
for (const word of requiredWords) {
  const geometry = new TextGeometry(word, { font, size: 1, depth: 0.05, curveSegments: 8, bevelEnabled: false });
  geometry.computeBoundingBox();
  const position = geometry.getAttribute('position');
  assert(position.count > 0 && position.array.every(Number.isFinite), `${word}: invalid geometry`);
  assert(geometry.boundingBox.max.x > geometry.boundingBox.min.x, `${word}: no width`);
  assert(geometry.boundingBox.max.y > geometry.boundingBox.min.y, `${word}: no height`);
  geometry.dispose();
}
for (const [character, expectedHoles] of Object.entries({ A: 1, B: 2, D: 1, O: 1, P: 1, R: 1 })) {
  const holes = font.generateShapes(character, 1).reduce((sum, shape) => sum + shape.holes.length, 0);
  assert.equal(holes, expectedHoles, `${character}: counter contours were lost`);
}

await writeFile(output, `${json}\n`);
console.log(`Anton typeface: ${characters.length} glyphs, ${Buffer.byteLength(json) + 1} bytes; validated ${requiredWords.join(', ')}.`);
