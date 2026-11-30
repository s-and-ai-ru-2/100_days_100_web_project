/**
 * R60-T045 — Deterministic browser fixtures
 * Page: public/the_cube/index.html
 * Student: Ankit Kumar (2601010039)
 *
 * Tests that two fresh browser contexts produce the same asserted DOM state.
 * Locks viewport and replaces any external/random dependencies with fixtures.
 * Source anchor: button (the cube UI buttons)
 *
 * Run: node tests/course/r60-t045.mjs
 */

import { chromium } from 'playwright';
import { createServer } from 'http';
import { readFile } from 'fs/promises';
import { extname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '../../public/the_cube');

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
  '.png': 'image/png', '.ico': 'image/x-icon',
};

function startServer(root, port = 0) {
  return new Promise((res, rej) => {
    const srv = createServer(async (req, rsp) => {
      const safePath = req.url.split('?')[0];
      const file = join(root, safePath === '/' ? 'index.html' : safePath);
      try {
        const data = await readFile(file);
        rsp.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
        rsp.end(data);
      } catch {
        // Serve stub for CDN assets (three.js etc.) — empty JS so page doesn't crash on network block
        if (extname(req.url) === '.js') {
          rsp.writeHead(200, { 'Content-Type': 'application/javascript' });
          rsp.end('/* stub */');
        } else {
          rsp.writeHead(404);
          rsp.end('Not found');
        }
      }
    });
    srv.listen(port, '127.0.0.1', () => res(srv));
    srv.on('error', rej);
  });
}

function assert(condition, message) {
  if (!condition) { console.error(`\n  ✗ ASSERTION FAILED: ${message}\n`); process.exit(1); }
  console.log(`  ✓ ${message}`);
}

/** Capture deterministic DOM snapshot from one fresh context */
async function captureSnapshot(browser, url) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    // Freeze Date to make any timestamp-based content deterministic
    timezoneId: 'UTC',
  });

  // Stub Three.js CDN with a minimal deterministic shim so main.js executes without network or WebGL errors
  const threeShim = `
    (function() {
      function Vec2(x, y) { this.x = x || 0; this.y = y || 0; }
      Vec2.prototype.set = function(x, y) { this.x = x; this.y = y; return this; };
      function Vec3(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; }
      Vec3.prototype.set = function(x, y, z) { this.x = x; this.y = y; this.z = z; return this; };
      Vec3.prototype.copy = function(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; };
      Vec3.prototype.clone = function() { return new Vec3(this.x, this.y, this.z); };
      Vec3.prototype.add = function() { return this; };
      Vec3.prototype.sub = function() { return this; };
      Vec3.prototype.multiply = function() { return this; };
      Vec3.prototype.multiplyScalar = function() { return this; };
      Vec3.prototype.divideScalar = function() { return this; };
      Vec3.prototype.applyMatrix4 = function() { return this; };
      Vec3.prototype.applyAxisAngle = function() { return this; };
      Vec3.prototype.length = function() { return 1; };
      Vec3.prototype.normalize = function() { return this; };
      Vec3.prototype.round = function() { return this; };
      Vec3.prototype.crossVectors = function() { return this; };
      Vec3.prototype.dot = function() { return 0; };
      function Mat4() { this.elements = new Array(16).fill(0); }
      Mat4.prototype.makeRotationAxis = function() { return this; };
      Mat4.prototype.getInverse = function() { return this; };
      function Obj3D() {
        this.children = []; this.userData = {}; this.position = new Vec3();
        this.rotation = { x:0, y:0, z:0, set: function(){ return this; }, copy: function(){ return this; }, clone: function(){ return this; } };
        this.scale = new Vec3(1,1,1); this.quaternion = { setFromRotationMatrix: function(){}, multiply: function(){}, premultiply: function(){} };
        this.matrix = new Mat4(); this.matrixWorld = new Mat4();
      }
      Obj3D.prototype.add = function(c) { this.children.push(c); return this; };
      Obj3D.prototype.remove = function(c) { this.children = this.children.filter(x => x !== c); return this; };
      Obj3D.prototype.updateMatrix = function() {};
      Obj3D.prototype.updateMatrixWorld = function() {};
      Obj3D.prototype.lookAt = function() {};
      Obj3D.prototype.clone = function() { return new Obj3D(); };
      Obj3D.prototype.traverse = function(fn) { fn(this); this.children.forEach(c => c.traverse && c.traverse(fn)); };
      function Attr(arr, itemSize) {
        this.array = arr || []; this.itemSize = itemSize || 3; this.count = Math.floor(this.array.length / this.itemSize);
        this.needsUpdate = false;
      }
      Attr.prototype.setXYZ = function() { return this; };
      Attr.prototype.setXY = function() { return this; };
      Attr.prototype.getX = function() { return 0; };
      Attr.prototype.getY = function() { return 0; };
      Attr.prototype.getZ = function() { return 0; };
      function Geom() { this.attributes = { position: new Attr(), normal: new Attr() }; }
      Geom.prototype.addAttribute = function() { return this; };
      Geom.prototype.setIndex = function() { return this; };
      Geom.prototype.computeVertexNormals = function() {};
      Geom.prototype.dispose = function() {};
      function Mat() { this.color = { setHex: function(){}, set: function(){} }; }
      Mat.prototype.clone = function() { return new Mat(); };
      Mat.prototype.dispose = function() {};
      function Shape() {}
      Shape.prototype.moveTo = function() {};
      Shape.prototype.lineTo = function() {};
      Shape.prototype.quadraticCurveTo = function() {};
      function Renderer() {
        this.domElement = document.createElement('canvas');
        this.shadowMap = { enabled: false };
      }
      Renderer.prototype.setSize = function() {};
      Renderer.prototype.setPixelRatio = function() {};
      Renderer.prototype.setClearColor = function() {};
      Renderer.prototype.render = function() {};
      window.THREE = {
        DoubleSide: 2,
        Vector2: Vec2,
        Vector3: Vec3,
        Matrix4: Mat4,
        Object3D: Obj3D,
        Scene: Obj3D,
        Mesh: function(g, m) { Obj3D.call(this); this.geometry = g || new Geom(); this.material = m || new Mat(); },
        PerspectiveCamera: function() { Obj3D.call(this); this.fov = 45; this.aspect = 1; this.updateProjectionMatrix = function(){}; },
        AmbientLight: function() { Obj3D.call(this); },
        DirectionalLight: function() { Obj3D.call(this); },
        BufferGeometry: Geom,
        BoxBufferGeometry: Geom,
        PlaneBufferGeometry: Geom,
        PlaneGeometry: Geom,
        ExtrudeBufferGeometry: Geom,
        BufferAttribute: Attr,
        MeshBasicMaterial: Mat,
        MeshLambertMaterial: Mat,
        Shape: Shape,
        Color: function() { this.setHex = function(){}; this.set = function(){}; },
        Raycaster: function() { this.setFromCamera = function(){}; this.intersectObjects = function(){ return []; }; },
        WebGLRenderer: Renderer,
        Math: {
          degToRad: function(d) { return d * Math.PI / 180; },
          randFloat: function(low, high) { return low + Math.random() * (high - low); },
          randInt: function(low, high) { return low + Math.floor(Math.random() * (high - low + 1)); }
        }
      };
      window.THREE.Mesh.prototype = Object.create(Obj3D.prototype);
      window.THREE.Mesh.prototype.clone = function() { return new window.THREE.Mesh(this.geometry, this.material); };
      window.THREE.PerspectiveCamera.prototype = Object.create(Obj3D.prototype);
      window.THREE.AmbientLight.prototype = Object.create(Obj3D.prototype);
      window.THREE.DirectionalLight.prototype = Object.create(Obj3D.prototype);
    })();
  `;
  await ctx.route('**', (route) => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    if (u.includes('three')) {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: threeShim });
    }
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* stub */' });
  });

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  // Override Math.random to always return a fixed seed → deterministic
  await page.addInitScript(() => {
    let seed = 0.42;
    Math.random = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    // Freeze Date
    const fixedDate = new Date('2024-01-01T00:00:00Z').getTime();
    Date.now = () => fixedDate;
  });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 10000 });
  await page.waitForTimeout(500);

  // Collect deterministic DOM shape
  const snapshot = await page.evaluate(() => {
    const ui = document.querySelector('.ui');
    return {
      hasUI: !!ui,
      buttonCount: document.querySelectorAll('button').length,
      titleText: document.querySelector('.text--title')?.textContent?.trim() ?? '',
      timerText: document.querySelector('.text--timer')?.textContent?.trim() ?? '',
      statsCount: document.querySelectorAll('.stats').length,
      bodyChildren: document.body.children.length,
    };
  });

  await ctx.close();
  return { snapshot, errors };
}

let browser, server;

try {
  server = await startServer(ROOT);
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/`;
  console.log(`\n[R60-T045] Server started at ${url}`);

  browser = await chromium.launch({ headless: true });

  console.log('\n--- Context 1 ---');
  const run1 = await captureSnapshot(browser, url);
  console.log('  Snapshot:', JSON.stringify(run1.snapshot));

  console.log('\n--- Context 2 (fresh, same fixtures) ---');
  const run2 = await captureSnapshot(browser, url);
  console.log('  Snapshot:', JSON.stringify(run2.snapshot));

  console.log('\n--- Assertions ---');

  assert(run1.snapshot.hasUI, 'Context 1: .ui element exists');
  assert(run2.snapshot.hasUI, 'Context 2: .ui element exists');

  assert(
    run1.snapshot.buttonCount === run2.snapshot.buttonCount,
    `Both contexts render same button count (${run1.snapshot.buttonCount} vs ${run2.snapshot.buttonCount})`
  );

  assert(
    run1.snapshot.titleText === run2.snapshot.titleText,
    `Title text is identical ("${run1.snapshot.titleText}")`
  );

  assert(
    run1.snapshot.statsCount === run2.snapshot.statsCount,
    `Stats count matches (${run1.snapshot.statsCount})`
  );

  assert(
    run1.snapshot.bodyChildren === run2.snapshot.bodyChildren,
    `body child count matches (${run1.snapshot.bodyChildren})`
  );

  // Buttons must exist
  assert(run1.snapshot.buttonCount > 0, `At least one button is rendered (found ${run1.snapshot.buttonCount})`);

  // No uncaught errors in either run
  assert(run1.errors.length === 0, `Context 1: no uncaught page errors (${run1.errors.join('; ') || 'none'})`);
  assert(run2.errors.length === 0, `Context 2: no uncaught page errors (${run2.errors.join('; ') || 'none'})`);

  console.log('\n[R60-T045] All assertions passed ✓\n');
  process.exit(0);
} catch (err) {
  console.error('\n[R60-T045] Unexpected error:', err);
  process.exit(1);
} finally {
  await browser?.close();
  server?.close();
}
