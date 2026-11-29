import {mountDock} from './src/ui/dock.js';
import {mountKeyboard} from './src/ui/keyboard.js';
import {mountShell} from './src/ui/shell.js';
import {mountViewportOverlays} from './src/ui/overlays.js';
import {mountSidebar} from './src/ui/sidebar.js';
import {createGuardedStops} from './src/guarded-stop-scene.js';
import {animateAuxiliaryWheels} from './src/rolling-stock-animation.js';
import {stepRailway} from './src/railway-step.js';
import {vehiclesConflict,envelopeGap} from './src/railway-conflicts.js';
import {createFleetCommands} from './src/fleet-commands.js';
import {layoutFor,vehiclePose,vehiclePositions,deriveSwitchAssistance,collectRailwayState} from './src/railway-state.js';
import {poseDrawbar} from './src/br01-drawbar.js';
import {buildBR01,loadBR01} from './src/br01.js';
import {buildHenschel,loadHenschel} from './src/henschel.js';
import {buildBigBoy,loadBigBoy} from './src/big-boy.js';
import {createRailMaterial,fitSunShadow} from "./src/graphic-foundations.js";
import {createTurnoutPicking} from "./src/turnout-picking.js";
import {createTurnoutArrows} from './src/turnout-arrows.js';
import {turnoutArrowApproaches} from './src/turnout-arrow-approaches.js';
import {createTurnoutGlow,GLOW_CONFIG} from "./src/turnout-glow.js";
import {mountTurnoutInteraction} from "./src/turnout-interaction.js";
import {createTurnoutModel} from "./src/turnout-routes.js";
import {createTurnoutCommands} from "./src/turnout-commands.js";
import {mountTrainManagement} from "./src/train-management.js";
import { mountTrainDeck } from "./src/train-deck.js";
import { captureLocomotiveThumbnail } from "./src/locomotive-thumbnails.js";
import { createSwitchTopology, traceJourney } from "./src/next-switch.js";
import { mountNextSwitchHUD, createRouteHighlight, previewPoints } from "./src/next-switch-view.js";
import { LEGACY_BUILDINGS } from "./src/scenic-plan.js";
import { mountViewControls } from "./src/view-controls.js";
import { couplingDistance } from "./src/consist.js";
import { railGeometry } from "./src/rail-profile.js";
import { navigation, CAMERA_PRESETS, followingJourneyPose } from "./src/navigation.js";
import { QualityController } from "./src/quality.js";

import { locomotiveDetails, steam } from "./src/rolling-stock-art.js";
import { presentation } from "./src/presentation.js";
import { enrich } from "./src/scenery.js";
import { createNetwork, validateNetwork, loopPosition } from "./src/network.js";
import { Journey, routing, FixedClock } from "./src/simulation.js";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {loadScenarioProfile,findScenarioSpawn} from './src/scenario-profile.js';
import {loadV06Scene} from './src/scenario-v06-scene.js';
import {mountScenarioControls} from './src/ui/scenario-controls.js';
async function start() {
const $ = (id) => document.getElementById(id);
const scenarioAbort=new AbortController();
window.addEventListener('pagehide',e=>{if(!e.persisted)scenarioAbort.abort();});
const profile=await loadScenarioProfile(location.search,{baseURL:document.baseURI,signal:scenarioAbort.signal});
const isV06=profile.id==='v06',railHeightOffset=profile.railTop-5.95;
let scenarioControls=null,guardedStops=null;
const v06Scene=isV06?await loadV06Scene(profile,{baseURL:document.baseURI,signal:scenarioAbort.signal,onProgress:text=>{$('loadMsg').textContent=text;}}):null;
const host = $("view3d");
let nextSwitchHUD = null, trainDeck = null, trainManagement = null, uiShell = null, viewportOverlays = null, sidebarUI = null, dockUI = null, keyboardUI = null;
let highlightUntil=0,highlightUpdated=0;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#9fbcc5");
scene.fog = new THREE.Fog("#b8c3af", 1900, 3700);
const camera = new THREE.PerspectiveCamera(35, 1, 1, 6500);
camera.position.fromArray(CAMERA_PRESETS.overview.position);
camera.lookAt(new THREE.Vector3(...CAMERA_PRESETS.overview.target));
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.23;
host.prepend(renderer.domElement);
const effects = presentation(renderer, scene, camera);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.fromArray(CAMERA_PRESETS.overview.target);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = 1.38;
controls.minZoom = 0.65;
controls.minDistance = 250;
controls.maxDistance = 3600;
controls.maxZoom = 3.4;
controls.enablePan = true;
controls.update();
const materialCache = /* @__PURE__ */ new Map();
const mat = (hex, rough = 1, metal = 0) => {
  const key = [hex, rough, metal].join("/");
  if (!materialCache.has(key)) materialCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
  return materialCache.get(key);
};
const wood = mat("#876d4f"), earth = mat("#8d785f"), ballast = mat("#8c8476"), sleepers = mat("#50453b"), steel = mat("#889698", 0.46, 0.58);
const runningRailSteel=createRailMaterial();
const cream = mat("#cfbda3"), brick = mat("#a56b51"), roofRed = mat("#744a3f"), roofGray = mat("#5d655e"), gravel = mat("#9c9985");
const grassMaterials = [mat("#809767"), mat("#839b6b"), mat("#71895a"), mat("#91a470")];
const shadowCast = (o) => {
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
};
const box = (w, h, d, m, parent = scene, x = 0, y = 0, z = 0) => {
  const o = shadowCast(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m));
  o.position.set(x, y, z);
  if(!isV06||parent!==scene)parent.add(o);
  return o;
};
const sphere = (r, m, parent = scene, x = 0, y = 0, z = 0) => {
  const o = shadowCast(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m));
  o.position.set(x, y, z);
  if(!isV06||parent!==scene)parent.add(o);
  return o;
};
const cylinder = (r1, r2, h, m, parent = scene, x = 0, y = 0, z = 0, n = 10) => {
  const o = shadowCast(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), m));
  o.position.set(x, y, z);
  if(!isV06||parent!==scene)parent.add(o);
  return o;
};
const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let seed = 20261027;
const rnd = () => {
  seed = seed * 1664525 + 1013904223 >>> 0;
  return seed / 4294967296;
};
const val = (v) => typeof v === "number" ? v : 0;
const topLights = [];
const sun = new THREE.DirectionalLight("#ffe7c7", 2.45);
sun.position.set(-280, 1e3, 150);
sun.target.position.set(750, 0, 350);
scene.add(sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
fitSunShadow(sun);
scene.add(sun);
const skyLight = new THREE.HemisphereLight("#e5eff2", "#506344", 1.2);
scene.add(skyLight);
const fill = new THREE.DirectionalLight("#d4e5f4", 0.65);
fill.position.set(900, 600, 950);
scene.add(fill);
const ballastLayer = box(1500, 18, 700, mat("#77664d"), scene, 750, -12, 350);
ballastLayer.castShadow = false;
const ground = box(1498, 3, 698, mat("#799461"), scene, 750, -1.3, 350);
ground.castShadow = false;
function ellipse(x, z, rx, rz, y, color) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 9), color);
  o.scale.set(rx, y, rz);
  o.position.set(x, -4, z);
  o.castShadow = true;
  o.receiveShadow = true;
  if(!isV06)scene.add(o);
  return o;
}
box(1510, 30, 8, wood, scene, 750, -16, 702);
box(1510, 30, 8, wood, scene, 750, -16, -2);
box(8, 30, 706, wood, scene, -5, -16, 350);
box(8, 30, 706, wood, scene, 1505, -16, 350);
const routeHighlight=createRouteHighlight(scene);
const network = profile.network;
validateNetwork(network);
const toPath = (p) => ({ ...p, points: p.points.map((v) => new THREE.Vector3(v.x, 3.5, v.z)) });
const railPaths = Object.fromEntries(Object.entries(network.edges).map(([id, p]) => [id, toPath(p)]));
const loops = network.mainLoops;
function at(path, u) {
  const target = clamp(u, 0, 1) * path.length, ds = path.distance;
  let low = 0, high = ds.length - 1;
  while (high - low > 1) {
    const m = low + high >> 1;
    if (ds[m] < target) low = m;
    else high = m;
  }
  const t = clamp((target - ds[low]) / (ds[high] - ds[low] || 1), 0, 1);
  return path.points[low].clone().lerp(path.points[high], t);
}
function tangent(path, u) {
  let a = at(path, clamp(u - 1e-3, 0, 1)), b = at(path, clamp(u + 1e-3, 0, 1));
  return b.sub(a).normalize();
}
function addRail(path, label) {
  const points = path.points;
  const railbed = new THREE.BufferGeometry();
  let verts = [], indices = [], uv = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i], t = tangent(path, path.distance[i] / path.length), side = new THREE.Vector3(-t.z, 0, t.x).multiplyScalar(12.3);
    verts.push(p.x - side.x, 1.3, p.z - side.z, p.x + side.x, 1.3, p.z + side.z);
    uv.push(0, path.distance[i] / 18, 1, path.distance[i] / 18);
    if (i) {
      const k = i * 2;
      indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  railbed.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  railbed.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  railbed.setIndex(indices);
  railbed.computeVertexNormals();
  const bedMesh = new THREE.Mesh(railbed, ballast);
  bedMesh.receiveShadow = true;
  scene.add(bedMesh);
  for (const signed of [-1, 1]) {
    const mesh = new THREE.Mesh(railGeometry(path, signed), runningRailSteel);
    mesh.castShadow = true;
    scene.add(mesh);
  }
  const slpShape = new THREE.BoxGeometry(15, 1.8, 2.5), instances = Math.max(3, Math.floor(path.length / 12.5));
  const ties = new THREE.InstancedMesh(slpShape, sleepers, instances), obj = new THREE.Object3D();
  for (let i = 0; i < instances; i++) {
    const u = (i + 0.5) / instances, p = at(path, u), tan = tangent(path, u);
    obj.position.set(p.x, 2.65, p.z);
    obj.rotation.set(0, -Math.atan2(tan.z, tan.x), 0);
    obj.updateMatrix();
    ties.setMatrixAt(i, obj.matrix);
  }
  ties.instanceMatrix.needsUpdate = true;
  ties.receiveShadow = true;
  scene.add(ties);
  return { mesh: bedMesh, label };
}
if(!isV06)Object.values(railPaths).forEach((p) => addRail(p, p.id));
const windowDay = mat("#3f5d62"), windowNight = new THREE.MeshStandardMaterial({ color: "#ebc174", emissive: "#ffbb58", emissiveIntensity: 0.2, roughness: 0.9 });
function buildHouse(x, z, w, d, h, wall, roof, type = "house", orientation = 0) {
  const g = new THREE.Group();
  g.position.set(x, 1.5, z);
  g.userData.building = { w, d, h };
  g.rotation.y = orientation;
  if(!isV06)scene.add(g);
  const base = box(w, h, d, wall, g, 0, h / 2, 0);
  const pitch = type === "factory" ? 0.19 : 0.36, roofHeight = w * pitch * 0.5;
  const roofA = box(Math.hypot(w * 0.5, roofHeight) + 7, 3, d + 10, roof, g, -w * 0.25, h + roofHeight * 0.54, 0);
  roofA.rotation.z = Math.atan2(roofHeight, w * 0.5);
  const roofB = box(Math.hypot(w * 0.5, roofHeight) + 7, 3, d + 10, roof, g, w * 0.25, h + roofHeight * 0.54, 0);
  roofB.rotation.z = -Math.atan2(roofHeight, w * 0.5);
  const gable = new THREE.BufferGeometry();
  gable.setAttribute("position", new THREE.Float32BufferAttribute([-w / 2, h, d / 2, w / 2, h, d / 2, 0, h + roofHeight, d / 2, w / 2, h, -d / 2, -w / 2, h, -d / 2, 0, h + roofHeight, -d / 2], 3));
  gable.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 0.5, 1, 0, 0, 0, 0.5, 0.5], 2));
  gable.computeVertexNormals();
  const gableMesh = new THREE.Mesh(gable, wall);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  g.add(gableMesh);
  for (let side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      const pane = box(10, 13, 1, windowDay, g, i * w * 0.27, h * 0.52, side * (d / 2 + 0.8));
      const bright = box(8, 11, 1.5, windowNight, g, i * w * 0.27, h * 0.52, side * (d / 2 + 1.2));
      const trim = mat("#e1ceb0");
      box(12, 1.4, 2, trim, g, i * w * 0.27, h * 0.52 + 7, side * (d / 2 + 1.9));
      box(12, 1.4, 3, trim, g, i * w * 0.27, h * 0.52 - 7, side * (d / 2 + 1.9));
      box(0.7, 12, 2, trim, g, i * w * 0.27, h * 0.52, side * (d / 2 + 2));
      for (const dx of [-7, 7]) box(3.5, 14, 1.3, roofGray, g, i * w * 0.27 + dx, h * 0.52, side * (d / 2 + 1.2));
    }
  }
  box(15, 24, 1.2, roofRed, g, -w * 0.33, 12, d / 2 + 1);
  if (type === "factory") {
    box(8, h * 0.72, 8, mat("#996958"), g, w * 0.29, h * 0.99, -d * 0.3);
  }
  box(w + 8, 2, 2, mat("#534b40"), g, 0, h, d / 2 + 4);
  box(2, h, 2, mat("#645c4b"), g, w / 2 - 3, h / 2, d / 2 + 2);
  if (type !== "factory") {
    box(6, 14, 6, brick, g, w * 0.28, h + 10, -d * 0.22);
    box(8, 2, 8, mat("#6d6354"), g, w * 0.28, h + 18, -d * 0.22);
    box(20, 2, 7, mat("#a3977e"), g, -w * 0.33, 1, d / 2 + 4);
  }
  return g;
}
const hstyle = mat("#d8c4a6"), hbrick = mat("#b68d77"), hboard = mat("#98735b");
for (const b of LEGACY_BUILDINGS) {
  const building = buildHouse(b.x, b.z, b.w, b.d, b.h, [hstyle, hbrick, hboard, cream][b.style], [roofRed, roofGray][b.roof], b.type);
  building.name = b.id;
}
const logmat = mat("#7f6749");
for (let i = 0; i < 38; i++) {
  const x = 1070 + i % 10 * 8, z = 294 + Math.floor(i / 10) * 7;
  const l = cylinder(2.9, 2.9, 47, logmat, scene, x, 5.2 + Math.floor(i / 20) * 5, z, 7);
  l.rotation.z = PI / 2;
}
const tower = mat("#66665d");
cylinder(3.2, 3.2, 55, tower, scene, 915, 29, 331, 8);
const tank = cylinder(16, 14, 22, mat("#6a7d7c"), scene, 915, 65, 331, 12);
for (let j = 0; j < 4; j++) {
  const a = j * PI / 2;
  box(2, 46, 2, tower, scene, 915 + 11 * Math.cos(a), 25, 331 + 11 * Math.sin(a));
}
const round = mat("#9c8c72");
cylinder(7, 7, 2, round, scene, 915, 78, 331, 10);
const roadMat = mat("#686c61"), curb = mat("#aaa99a");
box(535, 1.2, 34, roadMat, scene, 412.5, 1.1, 500);
box(335, 1.2, 34, roadMat, scene, 987.5, 1.1, 500);
box(140, 1.2, 18, roadMat, scene, 750, 1.1, 489);
box(1008, 1, 2.5, curb, scene, 650, 1.8, 481);
box(535, 1, 2.5, curb, scene, 412.5, 1.8, 519);
box(335, 1, 2.5, curb, scene, 987.5, 1.8, 519);
box(140, 1, 2.5, curb, scene, 750, 1.8, 499);
for (let x = 198; x < 1110; x += 70) box(30, 0.5, 1.2, mat("#d2c8a5"), scene, x, 2, x > 680 && x < 820 ? 489 : 500);
const glow = new THREE.MeshStandardMaterial({ color: "#ead4a3", emissive: "#edb768", emissiveIntensity: 0.6 });
const lamps = [];
for (let x = 520; x <= 915; x += 78) {
  const pole = cylinder(0.7, 0.8, 27, tower, scene, x, 14, 522, 6);
  const ball = sphere(2.3, glow, scene, x, 29, 522);
  lamps.push(ball);
}
const controlOrder=isV06?profile.registry.ids:["WX-A","WX-B","Y-IN","Y-2","Y-3","Y-R1","Y-R2","Y-4"];
const profileSpecs=profile.registry.createSpecs();
const switchSpecs=controlOrder.map(id=>profileSpecs.find(s=>s.id===id));
switchSpecs.forEach(s=>{s.on=profile.initialStates[s.id];});
const turnoutModel=createTurnoutModel(network);
const switchTopology = createSwitchTopology(network, switchSpecs);
// Compatibility snapshot for existing railway diagnostics; no indicator meshes.
function switchIndicatorState(){return {active:turnoutInteraction.active,source:turnoutInteraction.source,markers:0,
  states:switchSpecs.map(s=>({id:s.id,on:s.on,position:[s.x,6.08+railHeightOffset,s.z]}))};}
const railWheel = mat("#292c2a", 0.8), chassisRed = mat("#9a3a30");
const locoBlack = mat("#323736", 0.62, 0.16), locoCrimson = mat("#b94334"), locoCream = mat("#d8c49a");
function wheelSet(group, len) {
  for (let a of [-len * 0.31, len * 0.31]) for (let side of [-6, 6]) {
    const o = cylinder(4.2, 4.2, 2, railWheel, group, a, 3.7, side, 12);
    o.rotation.x = PI / 2;
    o.userData.wheel = true;
  }
}
const br01Source = await loadBR01();
let henschelSource=null;
try { henschelSource=await loadHenschel(); }
catch(error){console.warn('Henschel model unavailable; BR 01 remains operational.',error);}
let bigBoySource=null;
function bigBoyTrain(id,loop){return {id,name:'Big Boy · '+(id+1),desc:'Footloose · CC BY 4.0 · articulated locomotive and fixed tender',modelKey:'big-boy',group:buildBigBoy(bigBoySource,id),carObjs:[],loop,cars:0,initial:{loop,cars:0,fraction:.22},speed:0,requestedSpeed:0,velocity:0,dir:1,lights:false,laps:0,mode:'loop'};}
function brTrain(id,loop){
  const group=buildBR01(br01Source,'engine',id),tender=buildBR01(br01Source,'tender',id);
  return {id,name:`BR 01 · ${id+1}`,desc:'BR 01 + tender · Tom Zimmermann',modelKey:'br01-engine',
    group,carObjs:[tender],loop,cars:1,initial:{loop,cars:1,fraction:.22},
    speed:0,requestedSpeed:0,velocity:0,dir:1,lights:id===0,laps:0,mode:'loop'};
}
function henschelTrain(id,loop){
  if(!henschelSource)throw new Error('Henschel model is unavailable');
  const group=buildHenschel(henschelSource,id);
  return {id,name:'Henschel DHG 500 C · '+(id+1),desc:'Henschel industrial shunter · accessviolation · CC BY-NC-SA 4.0',
    modelKey:'henschel-dhg-500-c',group,carObjs:[],loop,cars:0,initial:{loop,cars:0,fraction:.22},
    speed:0,requestedSpeed:0,velocity:0,dir:1,lights:false,laps:0,mode:'loop'};
}
const trains=[brTrain(0,isV06?network.metadata.mainLoops.find(loop=>loop.circuit==='C').lane:2)];
for(const t of trains)scene.add(t.group,...t.carObjs);
let nextTrainId = trains.length;
const trainById = id => trains.find(train => train.id === id);
const detached = [];
const selectRing = new THREE.Mesh(new THREE.TorusGeometry(25, 1.5, 5, 34), new THREE.MeshBasicMaterial({ color: "#efdc9d" }));
selectRing.rotation.x = PI / 2;
scene.add(selectRing);
let selected = 0, paused = false, day = 48, changes = 0, transferred = false, visitedRunaround = false, mission = 0;
const statuses = [
  { title: "First lap", body: "Complete one lap of the steam locomotive’s loop.", done: () => (trains[0]?.laps ?? 0) >= 1, detail: () => "Completed laps: " + (trains[0]?.laps ?? 0) + " / 1" },
  { title: "Change tracks", body: "Set WX-A or WX-B and drive a locomotive from one loop to another.", done: () => transferred, detail: () => transferred ? "Transfer completed" : "No transfer yet" },
  { title: "The long runaround", body: "Set the yard switches and drive the locomotive along either runaround route.", done: () => visitedRunaround, detail: () => visitedRunaround ? "Runaround completed" : "Waiting for the locomotive" },
];
if(isV06)Object.assign(statuses[2],{title:'Explore a branch',body:'Set the V06 switches and drive a locomotive onto a branch.',detail:()=>visitedRunaround?'Branch explored':'Waiting for a branch movement'});
function log(s) {
  $("log").textContent = s;
}
function ui() {
  trainDeck?.sync();
  trainManagement?.sync();
  $("switchCount").textContent = switchSpecs.filter((s) => s.on).length + " / " + switchSpecs.length;
  if(!$("switchList").children.length){
    $("switchList").innerHTML=switchSpecs.map((s,i)=>`<div class="switchCell" data-switch-hover="${i}"><button class="sw" data-switch="${i}"><b>${s.id}</b><small>${s.name}</small></button></div>`).join("");
    $("switchList").querySelectorAll(".switchCell").forEach((cell,i)=>{
      cell.querySelector("button").onclick=()=>requestToggle(switchSpecs[i].id,"panel");
    });
  }
  $("switchList").querySelectorAll("button").forEach((b,i)=>b.classList.toggle("active",switchSpecs[i].on));
  $("missionIndex").textContent = mission + 1 + " / " + statuses.length;
  $("missionName").textContent = statuses[mission].title;
  $("missionText").textContent = statuses[mission].body;
  missionUI();
  nextSwitchHUD?.refresh(true);
  sidebarUI?.update();
}
function missionUI() {
  $("missionStatus").textContent = statuses[mission].done() ? "\u2713 Mission completed" : statuses[mission].detail();
}
function select(id) {
  if(!trainById(id))return;
  selected = id;
  trainDeck?.select(id);
  ui();
}
function requestToggle(controlId,origin) {
  const result = turnoutCommands.requestToggle(controlId,origin);
  if (!result.changed) {
    log(result.message);
    nextSwitchHUD?.refresh(true);
    return result;
  }
  const s = switchSpecs.find(s => s.id === controlId);
  changes++;
  log(s.name + ": " + (s.on ? "diverging" : "straight"));
  ui();
  return result;
}
const route = routing(network, (id) => switchSpecs.find((s) => s.id === id)?.on);
const turnoutCommands=createTurnoutCommands({registry:profile.registry,switchSpecs,trains,route,
  getSafety:id=>getSwitchAssistance().safetyByControl.get(id)});
const fleetCommands=createFleetCommands({trains,detached,route});
function getSwitchAssistance() {
  return deriveSwitchAssistance({network,switchTopology,trains,detached,selected,switchSpecs,route,tracePoints:false});
}
function switchHUDState() {
  const state = getSwitchAssistance();
  document.querySelectorAll("[data-switch]").forEach((b)=>{
    const sw=switchSpecs[Number(b.dataset.switch)], safety=state.safetyByControl.get(sw.id);
    b.disabled=!safety || safety.blocked;
    b.parentElement.tabIndex=b.disabled?0:-1;
    b.parentElement.classList.toggle("is-disabled",b.disabled);
    b.title=!safety?"Insufficient safety data":safety.blocked?safety.message:"Change switch position";
    b.parentElement.title=b.title;
  });
  return state;
}
function initializeJourney(t) {
  const start=t.initial?.edge?{edge:t.initial.edge,s:t.initial.s,sign:t.initial.sign??1}:loopPosition(network,t.loop,t.initial?.fraction??.45);
  if(t.initial?.edge){t.mode=network.edges[t.initial.edge].lane!==undefined?"loop":"yard";t.section=t.initial.edge;}
  t.journey = new Journey(network,start.edge,start.s);
  // Journey coordinates increase in the chosen circuit direction, regardless
  // of the source segment's endpoint order.
  if(start.sign<0){t.journey.segments[0].sign=-1;t.journey.position=network.edges[start.edge].length-start.s;}
  t.requestedSpeed=t.speed;
  delete t.guard;
  t.velocity = 0;
  t.odometer = 0;
  t.previousLane = t.loop;
  t.journey.ensure(t.journey.position - layoutFor(t).tail, route);
  if(t.modelKey==='big-boy')t.journey.ensure(t.journey.position+t.group.userData.couplers.front.x,route);
}
for(const t of trains) {
  if(isV06) {
    const spawn=findScenarioSpawn({network,switchTopology,trains,detached,route,train:t,station:true});
    if(!spawn)throw new Error('No safe initial V06 composition position');
    t.initial={...t.initial,...spawn};
  }
  initializeJourney(t);
}
function renderVehicles() {
  let selectedPoint = null;
  for (const t of trains) {
    const layout = layoutFor(t);
    t.journey.ensure(t.journey.position - layout.tail, route);
    const vehicles=[t.group,...t.carObjs];
    for(let i=0;i<vehicles.length;i++) {
      const group=vehicles[i],coordinate=t.journey.position-layout.offsets[i],pose=vehiclePose(t.journey,coordinate,group);
      if(i===0 && t.id===selected)selectedPoint=t.modelKey==='big-boy'
        ? followingJourneyPose(t.journey,coordinate,pose) : pose;
      if(i){group.visible=true;if(group.br01Gear)group.br01Gear.member.rotation.y=0;}
      group.position.set(pose.x,profile.railTop,pose.z);
      group.rotation.y=pose.angle;
      group.br01Pose?.(t.odometer,t.journey,coordinate,pose);
    }
    if(t.modelKey==='br01-engine'&&t.carObjs[0])poseDrawbar(t.group,t.carObjs[0]);
  }
  selectRing.visible=Boolean(selectedPoint);
  if(selectedPoint)selectRing.position.set(selectedPoint.x,isV06?profile.railTop+.5:5.2,selectedPoint.z);
  for (const d of detached) {
    d.group.visible = true;
    if(d.group.br01Gear)d.group.br01Gear.member.rotation.y=0;
    d.group.position.set(d.point.x,profile.railTop,d.point.z);
    d.group.rotation.y = d.point.angle;
  }
  return selectedPoint;
}
function advanceFleet(dt) {
  for (const result of stepRailway({trains,detached,route},dt)) {
    const t=result.train;
    if(result.notify){
      log(result.kind==='train'?"Protection: trains too close. Automatic stop.":result.kind==='wagon'?"Stationary wagon ahead. Stopped for coupling.":t.name+(result.kind==='terminal'?": end of track. Reverse direction.":": route blocked. Check switch alignment."));
      ui();
    }
    if(!result.moved)continue;
    const previousRoute = t.mode + "/" + t.loop + "/" + t.section;
    const location2 = t.journey.locate(), edge = network.edges[location2.edge];
    if (edge.lane !== void 0) {
      if (edge.lane !== t.previousLane) {
        transferred = true;
        t.previousLane = edge.lane;
      }
      t.loop = edge.lane;
      t.mode = "loop";
    } else if(edge.role==="crossover") {
      t.mode="loop";
    } else {
      t.mode = "yard";
      t.section = edge.id;
      if (edge.role?.startsWith("runaround")||isV06&&edge.role==="branch") visitedRunaround = true;
    }
    t.laps = Math.floor(t.journey.travel / loops[t.loop].length);
    if (previousRoute !== t.mode + "/" + t.loop + "/" + t.section) ui();
  }
}
function applyConsistCommand(result) {
  if (!result.changed) {if(result.message)log(result.message);return;}
  renderVehicles();ui();log(result.message);
}
function uncouple() {applyConsistCommand(fleetCommands.uncouple(selected));}
function couple() {applyConsistCommand(fleetCommands.couple(selected));}
function removeWagon(group) {
  scene.remove(group);
}
function reset() {
  guardedStops.clear();
  for (const d of detached) removeWagon(d.group);
  detached.length = 0;
  switchSpecs.forEach((s) => {
    s.on = profile.initialStates[s.id];
  });
  if(isV06)trains.forEach(t=>{delete t.journey;});
  trains.forEach(t => {
    if(t.modelKey==='br01-engine'&&!t.carObjs.length){
      const tender=buildBR01(br01Source,'tender',t.id);
      scene.add(tender);t.carObjs.push(tender);
    }
    Object.assign(t,{loop:t.initial.loop,speed:0,dir:1,cars:t.carObjs.length,laps:0,mode:'loop'});
    if(isV06) {
      const spawn=findScenarioSpawn({network,switchTopology,trains,detached,route,train:t,station:t.id===0,lane:t.initial.loop});
      if(!spawn)throw new Error('No safe V06 reset position');
      t.initial={...t.initial,...spawn};t.loop=spawn.loop;
    }
    initializeJourney(t);
  });
  guardedStops.clear();
  paused = false;
  mission = 0;
  transferred = visitedRunaround = false;
  $("pause").textContent = "\u2161 Pause";
  ui();
  trainManagement?.invalidateReferences();
  log("Reset completed.");
}
function setTrainSpeed(id,value) {
  if(fleetCommands.setSpeed(id,value)){trainDeck?.sync();guardedStops.update(performance.now());}
}
function reverseTrain(id) {
  const train=fleetCommands.reverse(id);if(!train)return;
  log(train.name+" reversed direction");trainDeck?.sync();nextSwitchHUD?.refresh(true);
}
function stopTrain(id) {
  const train=fleetCommands.stop(id);if(!train)return;
  guardedStops.update(performance.now());
  ui();log(train.name+" stopped");
}
function stopAllTrains() {
  guardedStops.bell.setActive(false);
  fleetCommands.stopAll();ui();log("STOP ALL · every train stopped");
}
function releaseTrainResources(group){
  if(group.userData.disposeRollingStock)return group.userData.disposeRollingStock();
  group.userData.headMaterial?.dispose();
  group.userData.beam?.dispose();
}
function removeTrain(train) {
  const index=trains.indexOf(train);
  if(index<0 || !canRemoveTrain(train))return false;
  trains.splice(index,1);
  for(const vehicle of [train.group,...train.carObjs])scene.remove(vehicle);
  releaseTrainResources(train.group);
  guardedStops.remove(train.id);
  if(selected===train.id)selected=trains[index]?.id??trains.at(-1)?.id??null;
  $('addTrain').disabled=false;
  renderVehicles();ui();guardedStops.update(performance.now());updateRouteHighlight(true);
  return true;
}
function canRemoveTrain(train) {
  return train.velocity===0 && train.speed===0 && train.requestedSpeed===0;
}
function addTrain(modelKey='br01-engine') {
  if(trains.length>=4){log("A session supports up to four trains.");return null;}
  if(!['br01-engine','henschel-dhg-500-c','big-boy'].includes(modelKey))throw new RangeError('Unknown playable locomotive');
  if(modelKey==='henschel-dhg-500-c'&&!henschelSource){log('Henschel model unavailable.');return null;}
  if(modelKey==='big-boy'&&!bigBoySource){log('Big Boy model unavailable.');return null;}
  const t=modelKey==='br01-engine'?brTrain(nextTrainId,0):modelKey==='big-boy'?bigBoyTrain(nextTrainId,0):henschelTrain(nextTrainId,0);
  const spawn=findScenarioSpawn({network,switchTopology,trains,detached,route,train:t});
  if(!spawn){releaseTrainResources(t.group);log('No free track section for this locomotive.');return null;}
  t.initial={...spawn,cars:t.cars};t.loop=spawn.loop;initializeJourney(t);
  nextTrainId++;
  t.group.userData.dynamic=true;
  for(const car of t.carObjs)car.userData.dynamic=true;
  trains.push(t);scene.add(t.group,...t.carObjs);
  $('addTrain').disabled=trains.length>=4;
  renderVehicles();ui();return t.id;
}
$("stopAll").onclick=stopAllTrains;
function addAndSelectTrain(modelKey='br01-engine') {
  if(modelKey==='big-boy'&&!bigBoySource)return loadBigBoy().then(source=>{bigBoySource=source;return addAndSelectTrain(modelKey);}).catch(error=>{console.warn('Big Boy model unavailable.',error);log('Big Boy could not be loaded.');return null;});
  const id=addTrain(modelKey);
  if(id!==null)select(id);
  return id;
}
$("addTrain").onclick=()=>addAndSelectTrain();
$("routePreview").onclick=()=>{
  highlightUntil=performance.now()<highlightUntil?0:performance.now()+15000;
  highlightUpdated=0;updateRouteHighlight(true);
};
function updateRouteHighlight(force=false) {
  const now=performance.now(),active=now<highlightUntil;
  $("routePreview").setAttribute("aria-pressed",String(active));
  if(!active){routeHighlight.root.visible=false;return;}
  if(!force && now-highlightUpdated<200)return;
  highlightUpdated=now;
  routeHighlight.update(previewPoints(network,getSwitchAssistance().preview,1800),true);
}
function toggleTrainLights(id) {
  if(fleetCommands.toggleLights(id))ui();
}
$("day").oninput = (e) => {
  day = +e.target.value;
  $("sun").textContent = day < 42 ? "\u2600" : day < 72 ? "\u25D0" : "\u263E";
};
$("nextMission").onclick = () => {
  mission = (mission + 1) % statuses.length;
  ui();
};
$("pause").onclick = () => {
  guardedStops.bell.setActive(false);
  paused = !paused;
  $("pause").textContent = paused ? "\u25B6 Resume" : "\u2161 Pause";
  log(paused ? "Simulation paused." : "Simulation resumed.");
  trainDeck?.update();uiShell?.update();
};
// Reset intent is mounted after the real Train Management generation is available.
$("homeView").onclick = () => {
  nav.select("overview");
  $("cameraView").value = "overview";
};
$("cameraView").onchange = (e) => nav.select(e.target.value);
$("planBtn").onclick = () => {
  const paths = Object.values(network.edges).map((p) => '<polyline points="' + p.points.map((v) => v.x + "," + v.z).join(" ") + '" fill="none" stroke="' + (p.lane === void 0 ? "#a65c2e" : "#35483c") + '" stroke-width="4"/>').join("");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1500 700"><rect width="1500" height="700" fill="#e4e7d9"/>' + paths + "</svg>";
  const img = document.querySelector(".planImage");
  if (img.dataset.blob) URL.revokeObjectURL(img.dataset.blob);
  img.dataset.blob = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  img.src = img.dataset.blob;
  $("planModal").hidden = false;
};
$("helpBtn").onclick = () => $("helpModal").hidden = false;
document.querySelectorAll("[data-close]").forEach((btn) => btn.onclick = () => $(btn.dataset.close).hidden = true);
document.querySelectorAll(".modal").forEach((el) => el.onclick = (e) => {
  if (e.target === el) el.hidden = true;
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") document.querySelectorAll(".modal").forEach((e2) => e2.hidden = true);
});
trains.forEach((t) => {
  t.group.userData.dynamic = true;
  t.carObjs.forEach((o) => o.userData.dynamic = true);
});
selectRing.userData.dynamic = true;
selectRing.userData.pickThrough = true;
routeHighlight.root.userData.pickThrough = true;
const scenic = v06Scene??enrich(scene, renderer, { ballast, ground, wood, network, roofMaterials: [roofRed, roofGray], wallMaterials: [hstyle, hbrick, hboard, cream], foundation: ballastLayer });
if(isV06){scenic.attach(scene);routeHighlight.root.position.y=.3;}
const nav = navigation(camera, controls, { height: scenic.cameraHeight, buildings: scenic.buildings });
if(isV06){
  const train=trains[0],journey=train.journey;
  const centre=(train.group.userData.couplers.front.x-layoutFor(train).tail)/2;
  const point=journey.locate(journey.position+centre);
  const station=CAMERA_PRESETS.station;
  controls.target.set(point.x,station.target[1],point.z);
  camera.position.fromArray(station.position).sub(new THREE.Vector3(...station.target)).add(controls.target);
  camera.zoom=2;
  camera.updateProjectionMatrix();
  controls.update();
  controls.dispatchEvent({type:"start"});
  $("cameraView").value="manual";
}
const views = mountViewControls({ camera, controls, navigation: nav, host: $("viewControls"), onViewChange: (preset) => {
  $("cameraView").value = preset;
} });
trainDeck = mountTrainDeck({host:$("trainDeck"),tabs:$("tabs"),network,getTrains:()=>trains,getSelected:()=>selected,isPaused:()=>paused,
  onSelect:select,onSpeed:setTrainSpeed,onReverse:reverseTrain,onStop:stopTrain,onLights:toggleTrainLights,onUncouple:uncouple,onCouple:couple,
  onFocus:(id)=>{nav.focus(trainById(id).journey.locate());$("cameraView").value="manual";}
});
trainManagement=mountTrainManagement({button:$("trainManagement"),getTrains:()=>trains,getDetached:()=>detached,getSelected:()=>selected,getImportedCatalog:()=>[],
  onAdd:addAndSelectTrain,onRemove:removeTrain,canRemove:canRemoveTrain,
  onSelect:select,onFocus:(id)=>{select(id);nav.focus(trainById(id).journey.locate());$("cameraView").value="manual";}
});
dockUI=mountDock({host:$("trainDeck"),tabs:$("tabs"),button:$("reset"),getTrains:()=>trains,getSelected:()=>selected,onSelect:select,
  getGeneration:()=>trainManagement.sessionSummary.generation,onReset:reset});
keyboardUI=mountKeyboard({navigation:nav,hasTrain:()=>Boolean(trainById(selected)),onStop:()=>$("stop")?.click()});
uiShell=mountShell({management:trainManagement,isPaused:()=>paused});
scenarioControls=mountScenarioControls({profile,scenic,management:trainManagement,stopAll:stopAllTrains});
nextSwitchHUD = mountNextSwitchHUD({host,network,getState:switchHUDState});
const quality = new QualityController({ profile: isV06 || innerWidth < 700 ? "low" : "high" });
function applyQuality(profile) {
  $("quality").querySelector("[value=auto]").textContent = "Auto \xB7 " + (profile === "low" ? "Low" : "High");
  renderer.setPixelRatio(profile === "low" ? 1 : Math.min(devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = profile !== "low";
  if(isV06)guardedStops?.clear();
  scenic.setQuality(profile);
  resize();
}
$("quality").onchange = (e) => applyQuality(quality.setMode(e.target.value));
quality.setMode("auto");
applyQuality(quality.profile);
document.addEventListener("visibilitychange", () => {
  if (document.hidden){quality.update(0, false);turnoutInteraction.clear(); }
});
const observer = new ResizeObserver(resize);
observer.observe(host);
function resize() {
  const w = host.clientWidth, h = host.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  effects.resize(w, h);
  camera.aspect = w / h;
  camera.fov = Math.max(35, Math.min(65, 49 / camera.aspect));
  camera.updateProjectionMatrix();
}
const smoke = steam(scene);
let animationHandle = 0;
window.addEventListener("pagehide", (e) => {
  if (e.persisted) return;
  cancelAnimationFrame(animationHandle);
  observer.disconnect();
  controls.dispose();
  views.dispose();
  nextSwitchHUD?.dispose();
  routeHighlight.dispose();
  turnoutInteraction.dispose();
  motionPreference.removeEventListener('change',onMotionPreference);
  turnoutGlow.dispose();
  guardedStops.dispose();
  turnoutArrows.dispose();
  turnoutPicking.dispose();
  viewportOverlays?.dispose();
  sidebarUI?.dispose();
  uiShell?.dispose();
  trainManagement?.dispose();
  dockUI?.dispose();
  keyboardUI?.dispose();
  trainDeck?.dispose();
  nav.dispose();
  effects.dispose();

  if(isV06)scenic.dispose();
  const gs = /* @__PURE__ */ new Set(), ms = /* @__PURE__ */ new Set(), ts = /* @__PURE__ */ new Set();
  scene.traverse((o) => {
    if (o.geometry) gs.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) {
      ms.add(m);
      for (const value of Object.values(m)) if (value?.isTexture) ts.add(value);
    }
  });
  gs.forEach((g) => g.dispose());
  ms.forEach((m) => m.dispose());
  ts.forEach((t) => t.dispose());
  scenarioControls?.dispose();
  scenic.environment.dispose();
  renderer.dispose();
});
const clock = new FixedClock();
let last = performance.now(), frame = 0;
function tick(now) {
  const realDt = Math.max(0, (now - last) / 1e3);
  const dt = Math.min(0.2, realDt);
  last = now;
  if (!paused) {
    clock.update(dt, (step) => {
      advanceFleet(step);
    });
  }
  frame++;
  trainManagement?.update(now);
  const selectedPose = renderVehicles();
  trainDeck?.update();uiShell?.update();
  const night = clamp((day - 35) / 65, 0, 1);
  sun.intensity = lerp(2.65, 0.16, night);
  sun.color.copy(new THREE.Color(day>40?"#f4cd9d":"#fff0d5").lerp(new THREE.Color("#a9bee4"),night));
  renderer.toneMappingExposure = lerp(1.08, 0.89, night);
  skyLight.intensity = lerp(1.0, 0.22, night);
  fill.intensity = lerp(0.35, 0.07, night);
  scene.environmentIntensity = lerp(0.38, 0.07, night);
  trains.forEach((t) => {
    t.group.userData.headMaterial.emissiveIntensity = t.lights ? lerp(0.5, 3, night) : 0;
    t.group.userData.beam.visible = t.lights && night > 0.3;
  });
  scene.background.copy(new THREE.Color("#d0c3ac").lerp(new THREE.Color("#192737"), night));
  scene.fog.color.copy(scene.background);
  windowNight.emissiveIntensity = lerp(0.02, 2.4, night);
  windowNight.color.setRGB(lerp(0.15, 0.8, night), lerp(0.22, 0.56, night), lerp(0.24, 0.23, night));
  glow.emissiveIntensity = lerp(0.4, 2.8, night);
  if (nav.preset !== "follow") controls.update();
  nav.update(realDt, selectedPose);
  views.update();
  nextSwitchHUD?.refresh();
  sidebarUI?.update();
  updateRouteHighlight();
  if ($("cameraView").value !== nav.preset && nav.preset === "manual") $("cameraView").value = "manual";
  const nextQuality = quality.update(realDt, !document.hidden);
  if (nextQuality) applyQuality(nextQuality);
  scenic.zones.update(night, dt);
  scenic.station.update(night, dt);
  scenic.update(paused ? 0 : dt, camera);
  smoke.update(paused ? 0 : dt, trains[0]?.group, camera, Math.abs(trains[0]?.velocity ?? 0) > 2, quality.profile === "low");
  turnoutGlow.update(now);
  turnoutArrows.update(now);
  guardedStops.update(now);
  viewportOverlays?.update();
  effects.render(quality.profile === "cinema");
  if (frame % 35 === 0) {
    missionUI();
  }
  animationHandle = requestAnimationFrame(tick);
}
resize();
ui();
const turnoutPicking=createTurnoutPicking(turnoutModel,{heightOffset:railHeightOffset,raycastOccluders:isV06?scenic.raycastOccluders:null});
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const requestedGlow=new URLSearchParams(location.search).get('turnoutGlow');
const turnoutGlow=createTurnoutGlow(scene,turnoutModel,{heightOffset:railHeightOffset,variant:requestedGlow==='A'?'A':'B',reducedMotion:motionPreference.matches});
const turnoutArrows=createTurnoutArrows(scene,turnoutModel,{heightOffset:railHeightOffset,emphasizeSelection:isV06,getState:id=>switchSpecs.find(s=>s.id===id)?.on,choose:route,
  getApproaches:()=>turnoutArrowApproaches({network,topology:switchTopology,trains,choose:route}),reducedMotion:motionPreference.matches});
turnoutArrows.update(performance.now());
guardedStops=createGuardedStops({scene,network,getTrains:()=>trains,getDetached:()=>detached,host,terrainRoot:isV06?scenic.terrain:null,isPaused:()=>paused,reducedMotion:motionPreference.matches});
viewportOverlays=mountViewportOverlays({host,guardedStops,getCameraPreset:()=>nav.preset});
sidebarUI=mountSidebar({host:document.querySelector('.sidebar'),network,controlOrder,
  getSwitches:()=>switchSpecs.map(({id,on})=>({id,on})),getTrains:()=>trains,getSelected:()=>selected,
  onFocus:(id)=>{select(id);nav.focus(trainById(id).journey.locate());$('cameraView').value='manual';}
});
const onMotionPreference=()=>{guardedStops.setReducedMotion(motionPreference.matches);turnoutGlow.setReducedMotion(motionPreference.matches);turnoutArrows.setReducedMotion(motionPreference.matches);};
motionPreference.addEventListener('change',onMotionPreference);
const turnoutInteraction=mountTurnoutInteraction({canvas:renderer.domElement,camera,scene,controls,
  picker:turnoutPicking,panel:$("switchList"),controlIds:controlOrder,requestToggle,selectTrain:select,
  onIdentify:id=>turnoutGlow.identify(id),touchIdentifyMs:GLOW_CONFIG.touchHoldMs,registry:profile.registry});
$("loadMsg").hidden = true;
animationHandle = requestAnimationFrame(tick);
if (new URLSearchParams(location.search).has("diagnostics")) window.__serienDiagnostics = {
  guardedStopState:()=>guardedStops.snapshot,
  projectPoint(x,y,z) {
    const r=renderer.domElement.getBoundingClientRect(),p=new THREE.Vector3(x,y,z).project(camera);
    return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2,depth:p.z};
  },
  indicatorState:switchIndicatorState,
  turnoutGlowState:()=>turnoutGlow.snapshot,
  turnoutArrowsState:()=>{turnoutArrows.update(performance.now(),true);return turnoutArrows.snapshot;},
  setGlowVariant:variant=>turnoutGlow.setVariant(variant),
  turnoutInteractionState:()=>({active:turnoutInteraction.active,source:turnoutInteraction.source,regions:turnoutPicking.root.children.length,rendered:turnoutPicking.root.parent!==null}),
  requestToggle,
  turnoutView(controlId,options={}) {
    const on=switchSpecs.find(s=>s.id===controlId)?.on;
    return turnoutModel.read(controlId,on,{...options,choose:route,
      operationLock:getSwitchAssistance().safetyByControl.get(controlId)});
  },
  captureThumbnail(id) {
    const t=trainById(id);if(!t)throw new RangeError("Unknown locomotive");
    return captureLocomotiveThumbnail(renderer,t.group,scene.environment);
  },
  addTrain,
  placeTrain(id, edge, s, direction=1) {
    const t=trainById(id), track=network.edges[edge];
    if(!t || !track || !Number.isFinite(s) || s<0 || s>track.length || ![1,-1].includes(direction)) throw new RangeError("Invalid diagnostic train placement");
    const candidate=new Journey(network,edge,s);
    if(!candidate.ensure(candidate.position-layoutFor(t).tail,route)||!candidate.ensure(candidate.position+(t.group.userData.couplers?.front?.x??48),route)) throw new RangeError("Diagnostic consist does not fit");
    t.journey=candidate;t.dir=direction;t.requestedSpeed=t.speed=t.velocity=0;delete t.guard;
    if(track.lane!==undefined){t.loop=track.lane;t.previousLane=track.lane;t.mode="loop";}else{t.mode="yard";t.section=edge;}
    renderVehicles();ui();
  },
  step(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 120) throw new RangeError("Diagnostic step: 0…120 seconds");
    for (let remaining = seconds; remaining > 1e-9; remaining -= 1/60) {
      const dt = Math.min(1/60, remaining);
      advanceFleet(dt);
    }
    renderVehicles();
    trainDeck?.update();uiShell?.update();
    nextSwitchHUD?.refresh(true);
    sidebarUI?.update();
    updateRouteHighlight(true);
  },
  frames(intervals) {
    if(!Array.isArray(intervals)||intervals.length>10000||intervals.some(dt=>!Number.isFinite(dt)||dt<0))throw new RangeError("Invalid diagnostic frames");
    const frameClock=new FixedClock();
    for(const elapsed of intervals)frameClock.update(elapsed,advanceFleet);
    renderVehicles();trainDeck?.update();uiShell?.update();nextSwitchHUD?.refresh(true);sidebarUI?.update();updateRouteHighlight(true);
  },
  setSwitches(on) {
    if(!Array.isArray(on)||on.some((id)=>!switchSpecs.some((s)=>s.id===id)))throw new RangeError("Unknown diagnostic control");
    switchSpecs.forEach((s)=>{s.on=on.includes(s.id);});
    trains.forEach((t)=>t.journey.reconcile(layoutFor(t).tail,t.group.userData.couplers?.front?.x??48,route));ui();
  },
  railwayState() {
    return {occupied:collectRailwayState({network,switchTopology,trains,detached,route}).occupied,
      identities:{trains:trains.map(t=>[t.group,...t.carObjs].map(v=>v.uuid)),detached:detached.map(d=>d.group.uuid)}};
  },
  snapshot() {
  const hull = (group) => {
    group.updateWorldMatrix(true, true);
    const inverse = group.matrixWorld.clone().invert(), out = [];
    group.traverse((o) => {
      if (!o.isMesh) return;
      let a = o;
      while (a && a !== group) {
        if (!a.visible) return;
        a = a.parent;
      }
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox, m = inverse.clone().multiply(o.matrixWorld);
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
        const p = new THREE.Vector3(x, y, z).applyMatrix4(m);
        out.push({ x: p.x, y: p.y + group.position.y, z: p.z });
      }
    });
    return out;
  };
  const assistance = getSwitchAssistance();
  const next = assistance.preview.next;
  return { scenario:{id:profile.id,sessionId:profile.sessionId,layoutId:profile.layoutId,railTop:profile.railTop,controllers:controlOrder,edges:Object.keys(network.edges).length,scenery:scenic.diagnostics??null}, consoles: {visible:trainDeck?.visibleIds, recent:trainDeck?.recentIds, active:selected}, nextSwitch: { site:next?.site.id ?? null, controls:next?.site.controls ?? [], name:next?.site.name ?? null, distance:next?.distance ?? null, outgoing:next?.outgoing ?? null, destination:next?.destination ?? null, stop:assistance.preview.stop, uncertain:assistance.preview.uncertain, safety:assistance.safety, highlighted:routeHighlight.root.visible, minimized:nextSwitchHUD?.panel.classList.contains("is-minimized") }, quality: { mode: quality.mode, profile: quality.profile }, camera: { preset: nav.preset, position: camera.position.toArray(), target: controls.target.toArray(),fov:camera.fov,aspect:camera.aspect,projectedBase:[-10,1510].flatMap(x=>[-34,0].flatMap(y=>[-10,710].map(z=>new THREE.Vector3(x,y,z).project(camera).toArray()))) },switchIndicators:switchIndicatorState(), render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ...renderer.info.memory }, stock: trains.map((t) => ({ id: t.id, name:t.name, speed:t.speed, requestedSpeed:t.requestedSpeed,guard:t.guard, velocity:t.velocity, dir:t.dir, lights:t.lights, modelKey:t.modelKey, journey:{position:t.journey.position,travel:t.journey.travel,segments:t.journey.segments.map(p=>({...p}))}, odometer:t.odometer,bigBoy:t.group.bigBoyState??null,animation:t.group.stockRig?{wheels:t.group.stockRig.wheels.map(w=>({angle:w.node.rotation[w.axis??'z'],radius:w.radius})),rods:t.group.stockRig.rods.map(r=>r.node.position.toArray()),bogies:t.group.stockRig.bogies.map(b=>b.node.rotation.y)}:null,hull: hull(t.group), cars: t.carObjs.map(hull), layout: layoutFor(t), vehicles: vehiclePositions(t).map((p) => ({ x:p.x, z:p.z, rendered:{x:p.vehicle.position.x,z:p.vehicle.position.z}, edge:p.edge, s:p.s, couplers:p.vehicle.userData.couplers, stock:p.vehicle.userData.stock??null, dimensions:p.vehicle.userData.assetDimensions ?? null })) })), detached: detached.map((d) => ({...d.point})), scenery: { tunnel:false, trees:scenic.trees, buildings:scenic.buildings }, pendingStops: scenic.zones.pendingStops.map((p) => p.edge) };
} };

}
start().catch(error=>{
  console.error('Scenario initialization failed:',error.message);
  const message=document.getElementById('loadMsg');message.hidden=false;message.textContent='This scenario could not be loaded. Retry, or return to Legacy.';
  const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.onclick=()=>location.reload();
  const legacy=document.createElement('a');legacy.textContent='Return to Legacy';const url=new URL(location.href);url.searchParams.set('scenario','legacy');legacy.href=url.href;message.append(document.createElement('br'),retry,document.createTextNode(' '),legacy);
});
