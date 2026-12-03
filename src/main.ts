import "./style.css";
import {
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { paperPlaneGeometry } from "./world/paperPlane";

const canvas = document.querySelector<HTMLCanvasElement>("#mundo");
if (!canvas) throw new Error("canvas #mundo não encontrado");

const renderer = new WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new Scene();
scene.background = new Color("#f3ead8");

const camera = new PerspectiveCamera(45, 1, 0.1, 100);
camera.position.set(0, 0.6, 4);
camera.lookAt(0, 0, 0);

scene.add(new HemisphereLight("#fff8ec", "#b9a88a", 2.2));
const sun = new DirectionalLight("#ffffff", 1.4);
sun.position.set(2, 3, 2);
scene.add(sun);

const plane = new Mesh(paperPlaneGeometry(), new MeshLambertMaterial({ color: "#fbf7ee", side: DoubleSide }));
plane.position.y = -0.6;
scene.add(plane);

function resize(): void {
  const { innerWidth: width, innerHeight: height } = window;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

renderer.setAnimationLoop((time) => {
  const t = time / 1000;
  if (!reduceMotion.matches) {
    plane.rotation.y = t * 0.6;
    plane.rotation.z = Math.sin(t * 1.3) * 0.15;
    plane.position.y = -0.6 + Math.sin(t * 0.9) * 0.08;
  }
  renderer.render(scene, camera);
});
