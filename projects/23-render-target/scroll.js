import * as THREE from "three";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { erstelleWelten } from "./welten.js";

gsap.registerPlugin(ScrollTrigger);

const canvas = document.querySelector("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const W = erstelleWelten(renderer);
const u = W.mischStoff.uniforms;

// nur der Würfel steht im hellen Raum
W.portalGruppe.visible = W.s2.visible = W.chromGruppe.visible = false;
W.innen.fog.near = 6;
W.innen.fog.far = 24;

const kamera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 60);
const hochkant = () => (window.innerWidth < window.innerHeight ? window.innerHeight / window.innerWidth : 1);
const fahrt = { p: 0 }; // 0 = oben, 1 = unten: die Kamera fährt langsam mit

// Die Welle steigt von unten in der Mitte auf, wie Wasser
u.uMitte.value.set(0.5, -0.05);
u.uReichweite.value = W.reichweite(0.5, -0.05);

// ── Der ganze Trick: der Scroll schiebt eine Zahl von 0 nach 1
gsap.to(u.uFortschritt, {
  value: 1,
  ease: "none",
  scrollTrigger: { trigger: "#welle", start: "top bottom", end: "bottom top", scrub: 1 },
});
gsap.to(fahrt, {
  p: 1,
  ease: "none",
  scrollTrigger: { trigger: "main", start: "top top", end: "bottom bottom", scrub: 1.5 },
});

// Texte stehen lassen: einblenden, wenn das Kapitel kommt
for (const k of document.querySelectorAll(".kapitel")) {
  gsap.from(k.children, {
    opacity: 0,
    y: 24,
    duration: 1.1,
    ease: "power3.out",
    stagger: 0.12,
    scrollTrigger: { trigger: k, start: "top 65%" },
  });
}

document.querySelector("#zurueck").addEventListener("click", () => (window.location.href = "./"));

const von = new THREE.Vector3(4.2, 2.6, 6.2);
const nach = new THREE.Vector3(1.4, 0.5, 5.2);
const uhr = new THREE.Timer();

function frame() {
  uhr.update();
  const t = uhr.getElapsed();
  W.bewege(t);

  kamera.position.lerpVectors(von, nach, fahrt.p).multiplyScalar(hochkant());
  // breit: der Würfel steht rechts vom Text, hochkant mittig
  kamera.lookAt(window.innerWidth > window.innerHeight ? -1.3 : 0, 0, 0);

  renderer.setRenderTarget(W.rt);
  renderer.render(W.innen, W.innenKamera);
  renderer.setRenderTarget(W.rtA);
  renderer.render(W.aussen, kamera);
  renderer.setRenderTarget(W.rtB);
  renderer.render(W.innen, kamera);
  renderer.setRenderTarget(null);

  u.uZeit.value = t;
  renderer.render(W.quadSzene, W.quadKamera);
  requestAnimationFrame(frame);
}
frame();

window.addEventListener("resize", () => {
  kamera.aspect = window.innerWidth / window.innerHeight;
  kamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  W.groesse();
  u.uReichweite.value = W.reichweite(0.5, -0.05);
  ScrollTrigger.refresh();
});
