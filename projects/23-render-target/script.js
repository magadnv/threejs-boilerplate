import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const canvas = document.querySelector("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

/* ---------- Welt B: die Welt im Würfel ---------- */
const innen = new THREE.Scene();
innen.background = new THREE.Color("#6fc9cf");
innen.fog = new THREE.Fog("#6fc9cf", 4, 13);

const innenKamera = new THREE.PerspectiveCamera(45, 1, 0.1, 40);

innen.add(new THREE.HemisphereLight("#ffffff", "#2a8f99", 1.6));
const sonne = new THREE.DirectionalLight("#fff6e8", 2.4);
sonne.position.set(3, 5, 2);
innen.add(sonne);

const kugelForm = new THREE.SphereGeometry(1, 48, 32);
const kugelStoff = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 });
const kugeln = [];
for (let i = 0; i < 26; i++) {
  const k = new THREE.Mesh(kugelForm, kugelStoff);
  const r = 0.15 + Math.random() * 0.45;
  k.scale.setScalar(r);
  k.userData = {
    x: (Math.random() - 0.5) * 9,
    y: (Math.random() - 0.5) * 5,
    z: (Math.random() - 0.5) * 9,
    tempo: 0.2 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2,
  };
  innen.add(k);
  kugeln.push(k);
}

/* ---------- Das Render Target: ein Bild, in das wir Welt B malen ---------- */
const rt = new THREE.WebGLRenderTarget(512, 512);

/* ---------- Welt A: der Raum, in dem du stehst ---------- */
const aussen = new THREE.Scene();
aussen.background = new THREE.Color("#f3f1ec");

const kamera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 50);
function abstand() {
  // hochkant weiter weg, damit der Würfel ganz ins Bild passt
  const a = window.innerWidth / window.innerHeight;
  return a < 1 ? 1 / a : 1;
}
kamera.position.set(4.2, 2.6, 6.2).multiplyScalar(abstand());

const wuerfel = new THREE.Mesh(
  new THREE.BoxGeometry(2, 2, 2),
  new THREE.MeshBasicMaterial({ map: rt.texture }) // ← die Textur IST das Bild aus Welt B
);
aussen.add(wuerfel);

// weicher Schatten unter dem Würfel
const schattenBild = document.createElement("canvas");
schattenBild.width = schattenBild.height = 128;
const g = schattenBild.getContext("2d");
const verlauf = g.createRadialGradient(64, 64, 0, 64, 64, 64);
verlauf.addColorStop(0, "rgba(20,20,20,0.28)");
verlauf.addColorStop(1, "rgba(20,20,20,0)");
g.fillStyle = verlauf;
g.fillRect(0, 0, 128, 128);
const schatten = new THREE.Mesh(
  new THREE.PlaneGeometry(4.2, 4.2),
  new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(schattenBild), transparent: true, depthWrite: false })
);
schatten.rotation.x = -Math.PI / 2;
schatten.position.y = -1.35;
aussen.add(schatten);

const controls = new OrbitControls(kamera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 4;
controls.maxDistance = 20;

/* ---------- Panel: verändern ---------- */
let zeileAn = true;
const zeile = document.querySelector("#zeile");
const ahaListe = document.querySelector("#ahas");
const gesehen = new Set();

function aha(id, text) {
  if (gesehen.has(id)) return;
  gesehen.add(id);
  const li = document.createElement("li");
  li.textContent = text;
  ahaListe.prepend(li);
}

zeile.addEventListener("click", () => {
  zeileAn = !zeileAn;
  zeile.textContent = zeileAn ? "renderer.setRenderTarget(rt);" : "// renderer.setRenderTarget(rt);";
  zeile.classList.toggle("aus", !zeileAn);
  if (!zeileAn) {
    aha(
      "friert",
      "Die Welt im Würfel friert ein. Das Target behält sein letztes Bild, bis du wieder hineinmalst. Welt B landet jetzt direkt auf dem Bildschirm und wird sofort von Welt A übermalt."
    );
  }
});

const groesse = document.querySelector("#groesse");
groesse.addEventListener("input", () => {
  const n = 2 ** Number(groesse.value);
  rt.setSize(n, n);
  document.querySelector("#aufl").textContent = n;
  document.querySelector("#aufl2").textContent = n;
  if (n <= 32) {
    aha(
      "klein",
      "Das Target ist ein eigenes Bild mit eigener Größe, unabhängig vom Bildschirm. Kleiner heißt schneller, aber pixelig. Für Spiegel und Portale reicht oft die halbe Auflösung."
    );
  }
});

/* ---------- Schleife ---------- */
const uhr = new THREE.Timer();

function frame() {
  uhr.update();
  const t = uhr.getElapsed();

  // Welt B bewegt sich
  for (const k of kugeln) {
    const d = k.userData;
    k.position.set(d.x + Math.sin(t * d.tempo + d.phase) * 0.6, d.y + Math.sin(t * d.tempo * 1.3 + d.phase) * 0.5, d.z);
  }
  innenKamera.position.set(Math.sin(t * 0.15) * 7, 1.2, Math.cos(t * 0.15) * 7);
  innenKamera.lookAt(0, 0, 0);

  wuerfel.rotation.y = t * 0.12;
  controls.update();

  // ── Der Kern: erst Welt B ins Target, dann Welt A auf den Bildschirm
  if (zeileAn) renderer.setRenderTarget(rt);
  renderer.render(innen, innenKamera);
  renderer.setRenderTarget(null);
  renderer.render(aussen, kamera);

  requestAnimationFrame(frame);
}
frame();

window.addEventListener("resize", () => {
  kamera.aspect = window.innerWidth / window.innerHeight;
  kamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
