// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Mesh,
  MeshLambertMaterial, MeshPhongMaterial, Object3D, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Uint16BufferAttribute, Vector2, Vector3, type Material, type Matrix4,
} from "three";
import type { Look } from "../core/profile.ts";
import { PostureChoice, type Posture } from "../core/ride/posture.ts";
import { glowPicture, lampLit, shineLamps } from "./lamps.ts";
import { extend, glsl, SPOTS } from "./shading.ts";
import { bend, shiny } from "./shine.ts";

// The model faces along x, y is up and z is to the right. All sizes are in metres.

export const WHEEL_M = 0.34;
const CRANK_M = 0.17;
const [THIGH_M, SHIN_M] = [0.41, 0.4];
const [UPPER_ARM_M, FOREARM_M] = [0.28, 0.25];

const at = (x: number, y: number, z = 0) => new Vector3(x, y, z);
const [REAR_AXLE, FRONT_AXLE] = [at(-0.5, WHEEL_M), at(0.5, WHEEL_M)];
const PEDAL_AXLE = at(-0.06, 0.28);
const SEAT_JOINT = at(-0.2, 0.78);
const [HEAD_TOP, HEAD_BOTTOM] = [at(0.345, 0.86), at(0.385, 0.73)];
const BAR = at(0.43, 0.92);

const [LYCRA, LYCRA_SIDE] = [new Color(0x1b1f27), new Color(0x2c3440)];
const SOCK = new Color(0xeef3f4);
const GAP = new Color(0x14161a);
const plain = (color: number) => lampLit(new MeshPhongMaterial({ color, shininess: 8, specular: 0x111111 }));
const glossy = (color: number, how: string) => shiny(lampLit(new MeshLambertMaterial({ color })), how);
/** Lacquer over paint. */
const LACQUER = "mirrors = 0.4; front = 0.1; rough = 0.17;";
const SKIN = plain(0xc58f6c);
const WHITE = glossy(0xf1f3f5, "rough = 0.4;");
const BLACK = glossy(0x17191d, "mirrors = 0.4; rough = 0.35;");
const RUBBER = plain(0x1d1d1f);
const RIM = shiny(lampLit(new MeshLambertMaterial({ color: 0x1b1d21, side: DoubleSide })), "mirrors = 0.45; rough = 0.25;");
const METAL = glossy(0x70757b, "front = 0.55; rough = 0.25; tint = vec3(0.95, 0.97, 1.0);");
const HAIR = plain(0x3a2a20);
const SCREEN = glossy(0x8fa39a, "rough = 0.15;");
/** How far the clothes flutter: seconds of wind, which go faster at speed, and how strong it is from 0 to 1. */
const WIND = { flutter: { value: 0 }, wind: { value: 0 } };
/** Cloth with folds, which are only light and shade. `large` says where they are deep. */
const cloth = (shininess: number, foldM: number, print = "", large = "0.0") => lampLit(extend(
  new MeshPhongMaterial({ vertexColors: true, shininess, specular: 0x222222 }), WIND,
  { common: "attribute vec3 onShape; varying vec3 vCloth; varying vec3 vOnShape;", begin_vertex: "vCloth = position; vOnShape = onShape;" },
  {
    common: `uniform float flutter, wind; varying vec3 vCloth; varying vec3 vOnShape;\n${SPOTS}`,
    color_fragment: print,
    normal_fragment_maps: /* glsl */ `
      vec2 onCloth = vec2(vCloth.x * 9.0 + vCloth.y * 26.0, vCloth.z * 11.0 + vCloth.y * 7.0);
      float fold = ${foldM.toFixed(5)} * (spots(onCloth) + 0.5 * spots(onCloth * 2.3 + 7.0));
      {
        float along = vOnShape.x, back = vOnShape.y, side = vOnShape.z;
        vec2 wide = vec2(vCloth.x * 5.0 + vCloth.y * 17.0 + 1.4 * flutter, vCloth.z * 8.0); // the folds run from the neck to the waist, with the wind
        fold += (${large}) * (0.019 * abs(spots(wide)) + 0.007 * wind * spots(wide * 1.9 + vec2(2.3 * flutter, 3.0)));
      }
      ${bend("fold")}
    `,
  },
));
const CLOTH = cloth(10, 0.0035, "", "0.5");

/** What a rider wears and rides, so that everybody can be told apart from far away. */
interface Kit { main: Color; dark: Color; band: Color; pale: Color; shell: Color; paint: Material; jersey: Material }
type KitColors = Record<"main" | "dark" | "band" | "pale" | "shell" | "paint", number>;

/** `pattern` puts bands on the back. The print is worked out for each pixel, so that its edges are sharp. */
function kit({ main, dark, band, pale, shell, paint }: KitColors, pattern: (colors: Record<"dark" | "band" | "pale", string>) => string): Kit {
  const colors = { main: new Color(main), dark: new Color(dark), band: new Color(band), pale: new Color(pale), shell: new Color(shell) };
  const [mainText, darkText, bandText, paleText] = [colors.main, colors.dark, colors.band, colors.pale].map(glsl) as [string, string, string, string];
  const jersey = cloth(10, 0.0035, /* glsl */ `
    float along = vOnShape.x, back = vOnShape.y, side = vOnShape.z;
    #define BETWEEN(value, from, to) (smoothstep(from - fwidth(value), from + fwidth(value), value) * (1.0 - smoothstep(to - fwidth(value), to + fwidth(value), value)))
    vec3 print = mix(${mainText}, ${darkText}, smoothstep(0.93, 0.945, side));
    ${pattern({ dark: darkText, band: bandText, pale: paleText })}
    float pocket = step(0.35, back) * (1.0 - smoothstep(0.224, 0.226, along));
    print = mix(print, ${darkText}, max(pocket, max(1.0 - step(0.035, along), step(0.94, along))));
    print = mix(print, print * 0.55, pocket * BETWEEN(side, 0.32, 0.345)); // the seams between the pockets
    print = mix(print, ${paleText}, step(0.35, back) * BETWEEN(along, 0.225, 0.234));
    diffuseColor.rgb = print;
  `, "0.12 + smoothstep(0.45, 0.2, along) * smoothstep(0.02, 0.1, along) + 0.9 * smoothstep(0.55, 0.95, side) * smoothstep(0.35, 0.6, along)"); // at the waist, and below the arms
  return { ...colors, paint: glossy(paint, LACQUER), jersey };
}

const KITS: Record<Look, Kit> = {
  // An arrow over the shoulders
  neutral: kit({ main: 0x1c8a97, dark: 0x0f4753, band: 0xffc53d, pale: 0xeef3f4, shell: 0xf4f6f7, paint: 0xd1362f }, ({ dark, band, pale }) => `
    float arrow = along + 0.1 * side;
    print = mix(print, ${dark}, BETWEEN(arrow, 0.52, 0.6));
    print = mix(print, ${band}, BETWEEN(arrow, 0.62, 0.675));
    print = mix(print, ${pale}, BETWEEN(arrow, 0.69, 0.703));`),
  // Dark shoulders, and wide straight bands
  male: kit({ main: 0x2456c4, dark: 0x101d42, band: 0xf4f6f8, pale: 0xff8a2b, shell: 0x1d3f96, paint: 0x23272f }, ({ dark, band, pale }) => `
    print = mix(print, ${dark}, step(0.66, along));
    print = mix(print, ${band}, BETWEEN(along, 0.42, 0.56));
    print = mix(print, ${pale}, BETWEEN(along, 0.462, 0.518));`),
  // Bands from the left hip to the right shoulder
  female: kit({ main: 0xf05a45, dark: 0x4a1636, band: 0xfff1dc, pale: 0xffc24a, shell: 0xf05a45, paint: 0xf1f3f5 }, ({ dark, band, pale }) => `
    float sash = along - 1.7 * vCloth.z;
    print = mix(print, ${dark}, step(0.76, sash));
    print = mix(print, ${band}, BETWEEN(sash, 0.6, 0.72));
    print = mix(print, ${pale}, BETWEEN(sash, 0.53, 0.565));`),
};
const SHORTS = cloth(26, 0.0012);
const PAINTED = shiny(lampLit(new MeshLambertMaterial({ vertexColors: true })), LACQUER);
const LIGHT = new MeshPhongMaterial({ color: 0xff2020, emissive: 0xcc0000 });
const LENS = new MeshPhongMaterial({ color: 0xf4f6ff, emissive: 0xfff4dc, emissiveIntensity: 0 });
const [TAIL, LAMP] = [at(-0.24, 0.825), at(0.5, 0.93)];
const RED_FROM = at(-0.89, 0.625); // well behind the lamp, or the legs would be bright red

/** The rider moves around the hips, and the head around the neck. The handlebars turn around the front of the frame. */
const [HIPS, NECK] = [at(-0.17, 0.97), at(0.3, 1.49)];
const STEERING_AXIS = HEAD_TOP.clone().sub(HEAD_BOTTOM).normalize();
const X = at(1, 0);
const WHEELBASE_M = FRONT_AXLE.x - REAR_AXLE.x;

const GRAVITY = 9.81;
const [MOST_LEAN, LEAN_MORE] = [0.42, 1.7]; // more than in reality at the speed of a climb, where it would hardly show, and as it really is in a fast bend
const MOST_STEERING = 0.35;
const FAST_MPS = 11; // from here the rider bends low

/** So high that a leg is almost straight at the bottom of the stroke. */
const SADDLE_UP_M = 0.022;
/** The bike leans the most just after the pedal is in front. */
const SWAY_LATER = 0.35;

/** Where the hips and the back are, compared with sitting. Angles in radians. */
interface Pose { forwardM: number; upM: number; /** The back, more than 0 is upright. */ back: number; /** How far the bike goes from side to side. */ sway: number; standing: number; drops: number }
const POSES: Record<Posture | "fast", Pose> = {
  seated: { forwardM: 0, upM: SADDLE_UP_M, back: 0, sway: 0, standing: 0, drops: 0 },
  fast: { forwardM: 0.01, upM: SADDLE_UP_M, back: -0.2, sway: 0, standing: 0, drops: 1 },
  climbing: { forwardM: 0.14, upM: 0.05, back: 0.06, sway: 0.085, standing: 1, drops: 0 },
  sprinting: { forwardM: 0.13, upM: 0.055, back: -0.38, sway: 0.13, standing: 1, drops: 1 },
  tucked: { forwardM: -0.03, upM: SADDLE_UP_M - 0.004, back: -0.36, sway: 0, standing: 0, drops: 1 },
  stopped: { forwardM: 0.17, upM: -0.09, back: 0.42, sway: 0, standing: 0, drops: 0 },
};
/** Now and then a seated rider looks at what is beside the road: how often, for how long, and how far. */
const [LOOK_EVERY_S, LOOK_S, LOOK_TURN] = [19, 2.6, 0.62];
/** A stopped rider leans to the left, on the foot that is on the ground. */
const STOPPED_LEAN = 0.1;
/** How the bodies differ from the neutral one, as factors. */
interface Build { shoulders: number; waist: number; hips: number; /** The body from front to back. */ depth: number; arms: number; legs: number; neck: number; chest: number; /** How clearly muscles show. */ tone: number }
const BUILDS: Record<Look, Build> = {
  neutral: { shoulders: 1, waist: 1, hips: 1, depth: 1, arms: 1, legs: 1, neck: 1, chest: 0, tone: 1 },
  male: { shoulders: 1.12, waist: 1.03, hips: 0.95, depth: 1.03, arms: 1.17, legs: 1.07, neck: 1.14, chest: 0, tone: 1.15 },
  female: { shoulders: 0.88, waist: 0.75, hips: 1.02, depth: 0.88, arms: 0.8, legs: 0.9, neck: 0.8, chest: 0.24, tone: 1.35 },
};

/** Where hands hold the bars: on the brake hoods, or below in the drops. */
const HOLDS = {
  hoods: { wrist: at(0.455, 0.995, 0.2), hand: at(0.488, 0.985, 0.2), turn: -0.2 },
  drops: { wrist: at(0.462, 0.852, 0.2), hand: at(0.5, 0.828, 0.2), turn: -0.55 },
};

/** What the rider does now. */
export interface RiderMoves {
  /** How far the wheels rolled. */
  turnedM: number;
  speedMps: number;
  powerW: number;
  cadenceRpm: number;
  gradientPercent: number;
  /** How sharply the road turns: 1 / radius in metres, and more than 0 to the left. */
  bend: number;
}

/** A cyclist on a road bike, made from simple smooth shapes. */
export class RiderModel {
  readonly group = new Group();
  private bike = new Group();
  private steering = new Group();
  private redGlow = new Sprite(new SpriteMaterial({ map: glowPicture(), color: 0xff2a1a, blending: AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  private wheels: Group[];
  private cranks = new Group();
  private pelvis = new Group();
  private torso = new Group();
  private head = new Group();
  private legs: { side: number; phase: number; thigh: Object3D; shin: Object3D; foot: Object3D }[];
  private arms: { side: number; upper: Object3D; lower: Object3D; hand: Object3D }[];
  private crankTurn = 0;
  private posture: PostureChoice;
  private build: Build;
  /** Hair that moves with the wind. */
  private ponytail = new Group();
  private speedMps = 0;
  private aliveS = 0;
  // These follow slowly, so that nothing jumps.
  private lean = 0;
  private steer = 0;
  private effort = 0;
  private stopped = 1;
  private now: Pose = { ...POSES.stopped };
  /** Goes ahead of `now`, so that every change starts and ends gently. */
  private soon: Pose = { ...POSES.stopped };
  /** Follows the trainer, which only tells it a few times a second. */
  private cadenceRpm = 0;

  /** From `sprintW` on, the rider sprints. */
  constructor(sprintW: number, look: Look = "neutral") {
    const build = (this.build = BUILDS[look]);
    const kit = KITS[look];
    this.posture = new PostureChoice(sprintW);
    this.wheels = [REAR_AXLE, FRONT_AXLE].map((axle) => {
      const made = wheel();
      made.position.copy(axle);
      return made;
    });
    this.cranks.position.copy(PEDAL_AXLE);
    this.cranks.add(
      ring(BLACK, 0.085, 0.006, 0.045), ring(METAL, 0.066, 0.005, 0.039), ...[0, 1, 2, 3].map((i) => tube(BLACK, 0.007, at(0, 0, 0.043), at(0.083 * Math.cos(0.8 + (i * Math.PI) / 2), 0.083 * Math.sin(0.8 + (i * Math.PI) / 2), 0.043))),
      tube(METAL, 0.012, at(0, 0, -0.07), at(0, 0, 0.07)),
      tube(BLACK, 0.011, at(0, 0, -0.07), at(CRANK_M, 0, -0.075)), tube(BLACK, 0.011, at(0, 0, 0.07), at(-CRANK_M, 0, 0.075)),
      tube(METAL, 0.009, at(CRANK_M, 0, -0.075), at(CRANK_M, 0, -0.15)), tube(METAL, 0.009, at(-CRANK_M, 0, 0.075), at(-CRANK_M, 0, 0.15)),
    );
    this.steering.position.copy(HEAD_BOTTOM);
    this.steering.add(around(HEAD_BOTTOM, this.wheels[1]!, handlebars(kit)));
    this.redGlow.position.copy(TAIL).add(at(-0.03, 0));
    this.redGlow.scale.setScalar(0.42);
    this.bike.add(this.redGlow);
    this.bike.add(this.wheels[0]!, this.cranks, frame(kit), this.steering);
    const body = upperBody(look, build, kit);
    this.pelvis.position.copy(HIPS);
    this.pelvis.add(around(HIPS, body.hips));
    this.torso.add(around(HIPS, body.torso), this.head);
    this.head.position.copy(NECK).sub(HIPS);
    if (look === "female") {
      this.ponytail.position.set(-0.105, -0.05, 0);
      this.ponytail.add(ponytail());
      body.head.add(this.ponytail);
    }
    this.head.add(around(NECK, body.head));
    this.legs = [{ side: -1, phase: 0 }, { side: 1, phase: Math.PI }].map((leg) => ({ ...leg, thigh: thigh(build, kit), shin: shin(build, kit), foot: shoe(kit) }));
    this.arms = [-1, 1].map((side) => ({ side, ...arm(side, build, kit) }));
    this.group.add(this.bike, this.pelvis, this.torso);
    for (const { thigh, shin, foot } of this.legs) this.group.add(thigh, shin, foot);
    for (const { upper, lower, hand } of this.arms) this.group.add(upper, lower, hand);
    this.group.rotation.order = "YZX";
    this.move({ turnedM: 0, speedMps: 0, powerW: 0, cadenceRpm: 0, gradientPercent: 0, bend: 0 }, 0);
  }

  /** 1 for all the detail of the body, and 2 for a quarter of the work. */
  setStep(step: number): void {
    this.group.traverse((part) => {
      const { triangles } = part.userData;
      if (triangles && part instanceof Mesh) part.geometry.setIndex(triangles[step - 1]);
    });
  }

  /** Lights the lamps on the bike and what they shine on. `on` goes from 0 to 1, and `view` is what turns the world to the camera. */
  setLamps(on: number, view: Matrix4): void {
    this.group.updateWorldMatrix(true, true);
    const { matrixWorld } = this.steering; // the beam turns with the front wheel
    const beamFrom = this.steering.localToWorld(LAMP.clone().sub(HEAD_BOTTOM));
    const [beamAhead, beamUp] = [at(1, 0), at(0, 1)].map((way) => way.transformDirection(matrixWorld)) as [Vector3, Vector3];
    shineLamps(on, { beamFrom, beamAhead, beamUp, redFrom: this.bike.localToWorld(RED_FROM.clone()) }, view);
    LENS.emissiveIntensity = on;
    LIGHT.emissiveIntensity = 0.6 + 2.4 * on;
    this.redGlow.material.opacity = 0.75 * on;
    this.redGlow.visible = on > 0;
  }

  move({ turnedM, speedMps, powerW, cadenceRpm, gradientPercent, bend }: RiderMoves, elapsedS: number): void {
    const follow = (now: number, goal: number, speed: number) => now + (goal - now) * (1 - Math.exp(-elapsedS * speed));
    for (const wheel of this.wheels) wheel.rotation.z = -(turnedM / WHEEL_M) % (2 * Math.PI);
    const force = (LEAN_MORE * speedMps ** 2 * bend) / GRAVITY;
    this.lean = follow(this.lean, MOST_LEAN * Math.tanh(force / MOST_LEAN), 4);
    this.steer = follow(this.steer, Math.max(-MOST_STEERING, Math.min(MOST_STEERING, Math.atan(WHEELBASE_M * bend))), 5);
    const pedals = cadenceRpm > 0;
    this.effort = follow(this.effort, pedals ? Math.min(1.3, 0.35 + powerW / 300) : 0, 2);
    this.aliveS += elapsedS;
    WIND.wind.value = Math.min(1, speedMps / 14);
    WIND.flutter.value = (WIND.flutter.value + elapsedS * (0.3 + 0.45 * speedMps)) % 500;
    this.speedMps = speedMps;
    const posture = this.posture.next({ speedMps, powerW, cadenceRpm, gradientPercent, isLeaning: Math.abs(this.lean) > 0.2 }, elapsedS);
    const goal = POSES[posture === "seated" && speedMps > FAST_MPS ? "fast" : posture];
    for (const part of Object.keys(goal) as (keyof Pose)[]) {
      const speed = posture === "sprinting" ? 9 : 6;
      this.soon[part] = follow(this.soon[part], goal[part], speed);
      this.now[part] = follow(this.now[part], this.soon[part], speed);
    }
    this.stopped = follow(this.stopped, posture === "stopped" ? 1 : 0, 5);

    this.cadenceRpm = pedals ? follow(this.cadenceRpm || cadenceRpm, cadenceRpm, 4) : 0;
    if (pedals) this.crankTurn = (this.crankTurn + (this.cadenceRpm / 60) * elapsedS * 2 * Math.PI) % (2 * Math.PI);
    else if (speedMps > 1) {
      // Rolling: level pedals, and in a bend the outer one low, so that the inner one cannot touch the road.
      const goal = this.lean > 0.12 ? -Math.PI / 2 : this.lean < -0.12 ? Math.PI / 2 : 0;
      const turn = Math.atan2(Math.sin(goal - this.crankTurn), Math.cos(goal - this.crankTurn));
      this.crankTurn += turn * (1 - Math.exp(-elapsedS * 4));
    }
    this.pose();
  }

  /** Puts every part where it belongs at this point of the pedal stroke. */
  private pose(): void {
    const { effort, lean, crankTurn, stopped, aliveS } = this;
    const { standing, drops, back } = this.now;
    // The left leg pushes while the first is above 0, and is at its lowest while the second is 1.
    const [push, down] = [Math.cos(crankTurn - SWAY_LATER), Math.sin(crankTurn)];
    this.group.rotation.x = -lean - STOPPED_LEAN * stopped;
    // Nobody sits perfectly still.
    const [drift, breath] = [Math.sin(aliveS * 0.7) + 0.6 * Math.sin(aliveS * 1.13 + 2), Math.sin(aliveS * (1.6 + 2.2 * effort))];

    // To one side and then to the other. Not while standing or riding hard.
    const look = Math.floor(aliveS / LOOK_EVERY_S);
    const looks = Math.sin(Math.PI * Math.min(1, (aliveS % LOOK_EVERY_S) / LOOK_S)) ** 2 * (look > 0 ? 1 : 0) * (look % 2 ? 1 : -1) * LOOK_TURN * (1 - standing) * (1 - drops) * Math.max(0, 1 - 0.7 * effort);

    // The bike goes from side to side below the rider, away from the leg that pushes.
    const sway = push * (0.005 * effort + this.now.sway);
    this.bike.rotation.x = sway;
    this.cranks.rotation.z = -crankTurn;
    this.steering.quaternion.setFromAxisAngle(STEERING_AXIS, this.steer - 0.25 * sway * standing);

    // Seated, the hips stay on the saddle and go with the bike. Standing, they stay above the pedals, and the bike goes from side to side below them.
    const onSaddle = at(HIPS.x + this.now.forwardM, HIPS.y + this.now.upM).applyAxisAngle(X, sway);
    const free = at(onSaddle.x, HIPS.y + this.now.upM + 0.012 * Math.cos(2 * crankTurn), -0.018 * push);
    this.pelvis.position.copy(onSaddle).lerp(free, standing);
    // They only tip a little towards the lower foot.
    this.pelvis.rotation.set(
      sway * (1 - standing) - down * (0.012 * effort * (1 - standing) + 0.045 * standing),
      push * (0.012 * effort + 0.03 * standing), 0.06 * standing + 0.6 * back * (1 - 0.3 * standing),
    );
    this.torso.position.copy(this.pelvis.position);
    this.torso.rotation.set(
      push * (0.035 * standing - 0.011 * effort) + 0.004 * drift + 0.8 * STOPPED_LEAN * stopped, // which keeps the shoulders above the wheels
      -push * (0.008 * effort + 0.02 * standing) + 0.25 * this.steer, back + 0.01 * standing * Math.cos(2 * crankTurn) + 0.006 * breath,
    );
    // Breathing makes the chest a little deeper.
    this.torso.scale.set(1 + 0.006 * breath, 1, 1 + 0.008 * breath);
    // The eyes stay level, and look into the bend.
    this.head.rotation.set(-this.torso.rotation.x + 0.6 * lean, 0.9 * this.steer + Math.max(-0.3, Math.min(0.3, 0.6 * lean)) - this.torso.rotation.y + looks, -this.torso.rotation.z * 0.85 - 0.02 * effort + 0.012 * drift + 0.012 * effort * Math.cos(2 * crankTurn));

    // It lies on the back, swings with every push, and lifts in the wind.
    this.ponytail.rotation.set(0, 0.16 * push * (0.4 * effort + standing) + 0.03 * drift, 0.16 + 0.8 * this.torso.rotation.z - 0.014 * Math.min(18, this.speedMps) + 0.05 * Math.sin(2 * crankTurn) * effort);

    const legRoot = (side: number) => at(0, 0.005, side * 0.085 * this.build.hips).applyEuler(this.pelvis.rotation).add(this.pelvis.position);
    for (const { side, phase, thigh, shin, foot } of this.legs) {
      const turn = crankTurn + phase;
      foot.position.set(PEDAL_AXLE.x + CRANK_M * Math.cos(turn), PEDAL_AXLE.y - CRANK_M * Math.sin(turn), side * 0.115).applyAxisAngle(X, sway);
      // The heel is low while pushing, and rises behind.
      foot.rotation.set(sway, 0, -0.13 - 0.17 * Math.sin(turn) + 0.13 * Math.cos(turn) * Math.min(1, effort));
      if (side < 0 && stopped > 0.001) {
        // On the ground, which stays level while the bike leans.
        const ground = at(0.02, 0.012, -0.24).applyAxisAngle(X, STOPPED_LEAN);
        foot.position.lerp(ground, stopped);
        foot.rotation.set(foot.rotation.x + STOPPED_LEAN * stopped, 0.12 * stopped, foot.rotation.z * (1 - stopped));
      }
      const ankle = at(-0.115, 0.1).applyEuler(foot.rotation).add(foot.position);
      const hip = legRoot(side);
      // Knees go out a little at the top, and the inner one points into the bend.
      const outward = side * (0.06 - 0.03 * Math.sin(turn) + 0.5 * Math.max(0, -lean * side));
      const knee = joint(hip, ankle, THIGH_M, SHIN_M, at(1, 0.4, outward));
      point(thigh, hip, knee);
      point(shin, knee, ankle);
    }

    const onBars = (place: Vector3) => place.sub(HEAD_BOTTOM).applyQuaternion(this.steering.quaternion).add(HEAD_BOTTOM).applyAxisAngle(X, sway);
    for (const { side, upper, lower, hand } of this.arms) {
      const shoulder = at(0.15, 1.325, side * 0.15 * this.build.shoulders).sub(HIPS).applyEuler(this.torso.rotation).add(this.torso.position);
      const hold = (part: "wrist" | "hand") => {
        const place = HOLDS.hoods[part].clone().lerp(HOLDS.drops[part], drops);
        // On the way between the two, the hand goes around the bars.
        return onBars(at(place.x - 0.12 * drops * (1 - drops), place.y, side * place.z));
      };
      const wrist = hold("wrist");
      // The arm that pulls bends more in a sprint.
      const elbow = joint(shoulder, wrist, UPPER_ARM_M, FOREARM_M, at(-0.4, -0.6, side * (0.55 + 0.25 * drops + 0.25 * standing * push * side)));
      point(upper, shoulder, elbow);
      point(lower, elbow, wrist);
      hand.position.copy(hold("hand"));
      hand.rotation.set(sway, this.steer, HOLDS.hoods.turn + (HOLDS.drops.turn - HOLDS.hoods.turn) * drops);
    }
  }
}

/** Holds parts in such a way that they turn around `centre`. */
function around(centre: Vector3, ...parts: Object3D[]): Group {
  const made = new Group().add(...parts);
  made.position.copy(centre).negate();
  return made;
}

/** The hips, the back with the neck, and the head, each to be moved by itself. */
function upperBody(look: Look, build: Build, kit: Kit): { hips: Object3D; torso: Object3D; head: Object3D } {
  // From the seat, along the bent back, to the neck: middle of the body, half its width and half its depth.
  // Angles are 0 at the back of the body and go round to the sides.
  const hips = loft(SHORTS, [
    [-0.215, 0.888, 0.05, 0.05], [-0.21, 0.913, 0.128, 0.1], [-0.187, 0.955, 0.158, 0.115], [-0.147, 1.015, 0.14, 0.1], [-0.115, 1.06, 0.115, 0.075],
  ], (_, back, side) => (side > 0.9 && back < 0.3 ? LYCRA_SIDE : LYCRA), (along, angle) => {
    const seat = hill(along, 0.33, 0.25);
    return shaped(build.hips, 0.5 + 0.5 * build.depth, angle) + seat * (0.12 * hill(Math.abs(angle), 0.72, 0.45) - 0.1 * hill(angle, 0, 0.17));
  });
  const jersey = loft(kit.jersey, [
    [-0.187, 0.962, 0.158, 0.116], [-0.176, 0.982, 0.171, 0.128], [-0.155, 1.012, 0.166, 0.125], [-0.115, 1.07, 0.151, 0.116], [-0.06, 1.14, 0.143, 0.108], [0.015, 1.22, 0.16, 0.117],
    [0.09, 1.29, 0.178, 0.117], [0.15, 1.345, 0.184, 0.102], [0.195, 1.385, 0.147, 0.081], [0.228, 1.418, 0.082, 0.066], [0.243, 1.434, 0.056, 0.056],
  ], () => kit.main, (along, angle) => {
    const beside = Math.abs(angle);
    const waist = hill(along, 0.33, 0.3);
    const wide = 1 + (build.shoulders - 1) * Math.min(1, Math.max(0, (along - 0.35) / 0.3)) + (build.waist - 1) * waist;
    return shaped(wide, build.depth, angle) + build.chest * hill(along, 0.6, 0.13) * hill(beside, 2.62, 0.45) + 0.055 * hill(along, 0.68, 0.13) * hill(beside, 0.75, 0.4) // shoulder blades
      - 0.05 * hill(along, 0.5, 0.3) * hill(angle, 0, 0.22) // the spine between the muscles of the back
      + 0.03 * hill(along, 0.42, 0.18) * hill(beside, 0.42, 0.25)
      + 0.075 * hill(along, 0.13, 0.07) * (hill(angle, 0, 0.28) + 0.8 * hill(beside, 0.8, 0.25)); // something to eat in the pockets
  });
  const neck = loft(SKIN, [[0.2, 1.39, 0.052, 0.052], [0.25, 1.44, 0.052, 0.054], [0.295, 1.48, 0.053, 0.056], [0.312, 1.505, 0.04, 0.04]], undefined, (along, angle) => build.neck + 0.07 * hill(Math.abs(angle), 0.55, 0.3) * (1 - along));

  const head = new Group();
  head.position.set(0.337, 1.53, 0);
  head.rotation.z = -0.12; // looking along the road
  head.add(
    ball(SKIN, 0.093, 0.105, 0.075), look === "male" ? ball(SKIN, 0.058, 0.055, 0.056, 0.02, -0.062) : ball(SKIN, 0.055, 0.05, look === "female" ? 0.045 : 0.05, 0.02, -0.062), // face and chin
    ball(SKIN, 0.016, 0.018, 0.011, 0.096, -0.018), // nose
    ball(SKIN, 0.017, 0.026, 0.009, -0.008, -0.012, -0.077), ball(SKIN, 0.017, 0.026, 0.009, -0.008, -0.012, 0.077),
    ball(HAIR, 0.078, 0.072, 0.073, -0.028, -0.012),
    ball(BLACK, 0.045, 0.02, 0.071, 0.06, 0.014), // glasses
    helmet(kit),
  );
  if (look === "male") head.add(ball(HAIR, 0.055, 0.042, 0.058, 0.021, -0.08)); // a short beard
  for (const side of [-1, 1]) {
    head.add(
      tube(BLACK, 0.0035, at(0.03, 0.03, side * 0.083), at(0.012, -0.055, side * 0.066)), tube(BLACK, 0.0035, at(-0.05, 0.02, side * 0.08), at(0.012, -0.055, side * 0.066)),
      tube(BLACK, 0.0035, at(0.012, -0.055, side * 0.066), at(0.02, -0.108, side * 0.012)), tube(BLACK, 0.004, at(0.06, 0.016, side * 0.07), at(-0.01, 0.01, side * 0.082)),
    );
  }
  return { hips, torso: new Group().add(jersey, neck), head };
}

/** From below the helmet backwards, with its zero point at the hair band. */
const ponytail = (): Object3D => new Group().add(
  ball(BLACK, 0.013, 0.016, 0.016),
  loft(HAIR, [[0.01, 0.004, 0.012, 0.012], [-0.025, 0.004, 0.021, 0.019], [-0.08, -0.012, 0.027, 0.022], [-0.14, -0.035, 0.023, 0.018], [-0.19, -0.062, 0.012, 0.01], [-0.215, -0.08, 0.003, 0.003]], undefined, (_, angle) => 1 + 0.07 * Math.cos(5 * angle)),
);

/** A shell with long openings from front to back, cut into it. */
function helmet(kit: Kit): Group {
  // Its poles are at the front and the back, so that its lines run along the openings, and their edges are straight.
  const shell = new SphereGeometry(1, 128, 72).rotateZ(Math.PI / 2);
  const places = shell.getAttribute("position");
  const colors: number[] = [];
  const color = new Color();
  for (let i = 0; i < places.count; i++) {
    const [x, y, z] = [places.getX(i), Math.max(-0.19, places.getY(i)), places.getZ(i)];
    const across = Math.abs(Math.atan2(z, Math.max(0.001, y)));
    // Two bridges keep the ribs together.
    const bridge = Math.max(slot(x - 0.32, 0.05), slot(x + 0.3, 0.05));
    const open = y < 0.12 ? 0 : (1 - bridge) * Math.max(...[0, 0.46, 0.92].map((middle) => slot(across - middle, 0.135) * slot(x + 0.05, 0.86 - 0.12 * middle)));
    const depth = 1 - 0.15 * open;
    // Longer and lower at the back.
    const tail = Math.max(0, -x);
    places.setXYZ(i, x * (0.138 + 0.02 * tail) * depth, y * 0.108 * depth * (1 - 0.1 * tail) - 0.012 * tail, z * 0.095 * depth * (1 - 0.06 * tail));
    colors.push(...color.copy(kit.shell).lerp(GAP, across > 1.53 || y < 0.02 ? 1 : Math.min(1, Math.max(0, (open - 0.35) / 0.3))).toArray());
  }
  shell.setAttribute("color", new Float32BufferAttribute(colors, 3));
  shell.computeVertexNormals();
  const made = new Group().add(new Mesh(shell, PAINTED), ball(BLACK, 0.128, 0.03, 0.086, -0.004, -0.004), ball(BLACK, 0.012, 0.016, 0.022, -0.118, -0.036));
  made.position.set(-0.012, 0.03, 0);
  made.rotation.z = 0.06;
  return made;
}

/** An arm, to be placed with its hand on the brake hood. `side` is -1 for left and 1 for right. */
function arm(side: number, { arms: thick, tone }: Build, { main, dark, band }: Kit): { upper: Object3D; lower: Object3D; hand: Object3D } {
  const upper = new Group().add(
    limb(CLOTH, [[-0.045, 0.012], [-0.025, 0.046], [0.015, 0.063], [0.08, 0.056], [0.15, 0.049], [0.18, 0.045]], (along) => (along > 0.86 ? band : along > 0.8 ? dark : main), () => 0.35 + 0.65 * thick),
    limb(SKIN, [[0.12, 0.035], [0.17, 0.042], [0.23, 0.0385], [0.275, 0.0355], [0.302, 0.024], [0.312, 0.01]], undefined, (along, angle) => thick + 0.08 * tone * hill(along, 0.35, 0.25) * Math.cos(angle) ** 2),
  );
  const lower = limb(SKIN, [[-0.036, 0.012], [-0.022, 0.029], [0.005, 0.0365], [0.06, 0.042], [0.15, 0.032], [0.25, 0.024], [0.27, 0.018]], undefined,
    (along, angle) => thick + 0.1 * hill(along, 0.3, 0.2) * hill(Math.abs(angle), 1.5, 0.7) + 0.14 * hill(along, 0.95, 0.15) * Math.sin(angle) ** 2);
  // Gloves without fingertips. The fingers lie around the bars, and the thumb on the inside.
  const hand = new Group().add(ball(BLACK, 0.047, 0.02, 0.036, -0.004, 0.002), ball(BLACK, 0.02, 0.017, 0.037, 0.034, -0.004));
  for (const [i, long] of [0.9, 1, 0.97, 0.82].entries()) {
    const z = (i - 1.5) * 0.0175 * side;
    const [knuckle, bend, tip] = [at(0.042, -0.002, z), at(0.042 + 0.026 * long, -0.018, z), at(0.034 + 0.018 * long, -0.045, z)];
    hand.add(tube(BLACK, 0.0092, knuckle, bend), ball(SKIN, 0.0092, 0.0092, 0.0088, bend.x, bend.y, z), tube(SKIN, 0.0085, bend, tip), ball(SKIN, 0.0085, 0.0085, 0.0085, tip.x, tip.y, z));
  }
  const [root, thumb] = [at(0.004, -0.004, -side * 0.034), at(0.04, -0.022, -side * 0.036)];
  hand.add(tube(BLACK, 0.0115, root, thumb), ball(SKIN, 0.0112, 0.011, 0.0105, thumb.x, thumb.y, thumb.z));
  return { upper, lower, hand };
}

// On legs, the angle is 0 at the front and half a turn at the back.
const thigh = ({ legs: thick, tone }: Build, { main, pale }: Kit): Object3D => {
  const muscles = (along: number, angle: number) => {
    const beside = Math.abs(angle);
    return thick + tone * (0.08 * hill(along, 0.4, 0.3) * hill(beside, 0.5, 0.55) + 0.07 * hill(along, 0.5, 0.3) * hill(beside, 2.6, 0.5) - 0.05 * hill(along, 0.5, 0.35) * hill(beside, 1.6, 0.35));
  };
  return new Group().add(
    limb(SHORTS, [[-0.06, 0.04], [-0.03, 0.082], [0.02, 0.096], [0.1, 0.092], [0.2, 0.077], [0.255, 0.069], [0.262, 0.06]],
      (along, _, side) => (along > 0.93 ? main : along > 0.9 ? pale : side > 0.9 ? LYCRA_SIDE : LYCRA), muscles),
    limb(SKIN, [[0.2, 0.055], [0.25, 0.066], [0.33, 0.056], [0.385, 0.05], [0.43, 0.046], [0.455, 0.02]], undefined, (along, angle) => thick
      + 0.13 * tone * hill(along, 0.5, 0.18) * hill(Math.abs(angle), 0.75, 0.35) // the muscles just above the knee
      + 0.12 * hill(along, 0.82, 0.1) * hill(angle, 0, 0.45) // the knee
      + 0.08 * hill(along, 0.7, 0.25) * hill(Math.abs(angle), 2.45, 0.25)), // the tendons behind it
  );
};

// The third number moves the muscle of the calf backwards.
const shin = ({ legs: thick, tone }: Build, { main }: Kit): Object3D => new Group().add(
  limb(SKIN, [[-0.03, 0.025], [0, 0.046], [0.05, 0.048, 0.005], [0.12, 0.054, 0.018], [0.19, 0.043, 0.012], [0.27, 0.032], [0.32, 0.02]], undefined, (along, angle) => thick
    + 0.19 * tone * hill(along, 0.42, 0.16) * hill(Math.abs(angle), 2.45, 0.42) // the two halves of the calf
    - 0.05 * hill(along, 0.45, 0.2) * hill(Math.abs(angle), 3.14, 0.2) - 0.07 * hill(along, 0.5, 0.3) * hill(Math.abs(angle), 0.8, 0.4)),
  limb(CLOTH, [[0.255, 0.028], [0.26, 0.0365, 0.003], [0.32, 0.0305], [0.375, 0.031], [0.405, 0.014]], (along) => (along < 0.34 ? main : SOCK),
    (along, angle) => thick + 0.1 * hill(along, 0.75, 0.2) * hill(Math.abs(angle), 3.14, 0.5)),
);

/** Its zero point is the pedal, under the ball of the foot. */
function shoe({ paint }: Kit): Object3D {
  const made = new Group();
  made.add(
    loft(WHITE, [[-0.165, 0.045, 0.014, 0.02], [-0.155, 0.05, 0.029, 0.034], [-0.11, 0.057, 0.034, 0.041], [-0.04, 0.047, 0.041, 0.034], [0.03, 0.036, 0.046, 0.024], [0.075, 0.032, 0.035, 0.018], [0.09, 0.03, 0.012, 0.008]]),
    loft(BLACK, [[-0.165, 0.016, 0.02, 0.006], [-0.15, 0.016, 0.033, 0.009], [-0.04, 0.014, 0.034, 0.008], [0.03, 0.013, 0.046, 0.009], [0.085, 0.018, 0.025, 0.007]]),
    ball(BLACK, 0.014, 0.008, 0.014, -0.045, 0.083), tube(BLACK, 0.004, at(-0.01, 0.07, -0.03), at(-0.01, 0.07, 0.03)), ball(paint, 0.004, 0.022, 0.02, -0.16, 0.055), // laces with a dial, and the heel
  );
  return made;
}

function frame({ paint }: Kit): Group {
  const made = new Group();
  made.add(
    tube(paint, 0.02, PEDAL_AXLE, HEAD_BOTTOM), tube(paint, 0.015, SEAT_JOINT, HEAD_TOP.clone().lerp(HEAD_BOTTOM, 0.2)),
    tube(paint, 0.016, PEDAL_AXLE, SEAT_JOINT), tube(paint, 0.021, HEAD_BOTTOM, HEAD_TOP),
    tube(BLACK, 0.0135, SEAT_JOINT, at(-0.225, 0.87 + SADDLE_UP_M)),
    ball(LIGHT, 0.012, 0.024, 0.015, -0.232, 0.825),
    // Two bottles, held by the frame
    ...[[at(0.07, 0.445), at(0.19, 0.565)], [at(-0.095, 0.45), at(-0.142, 0.612)]].flatMap(([low, high]) => {
      const up = high!.clone().sub(low!).normalize();
      const on = (part: number) => low!.clone().lerp(high!, part);
      return [
        tube(WHITE, 0.034, low!, on(0.72)), tube(paint, 0.0345, on(0.3), on(0.5)), tube(WHITE, 0.03, on(0.72), on(0.86)), tube(WHITE, 0.034, on(0.86), high!),
        tube(BLACK, 0.024, high!, high!.clone().addScaledVector(up, 0.018)), tube(BLACK, 0.01, high!, high!.clone().addScaledVector(up, 0.038)), tube(BLACK, 0.0365, on(0.12), on(0.17)), tube(BLACK, 0.0365, on(0.6), on(0.65)),
      ];
    }),
    // What changes gear
    ball(BLACK, 0.02, 0.028, 0.013, -0.49, 0.295, 0.072), tube(BLACK, 0.009, at(-0.488, 0.3, 0.07), at(-0.462, 0.215, 0.066)), ring(BLACK, 0.017, 0.005, 0.05, at(-0.478, 0.268)), ring(BLACK, 0.017, 0.005, 0.05, at(-0.46, 0.21)),
    // The chain and the small gears
    ...[0.05, 0.043, 0.036, 0.029, 0.022].map((radius, i) => ring(METAL, radius, 0.0032, 0.034 + 0.0045 * i, REAR_AXLE)),
    tube(RUBBER, 0.004, at(-0.5, 0.38, 0.045), at(-0.06, 0.365, 0.045)), tube(RUBBER, 0.004, at(-0.462, 0.193, 0.048), at(-0.06, 0.195, 0.045)),
    loft(BLACK, ([[-0.36, 0.893, 0.03, 0.01], [-0.345, 0.895, 0.068, 0.017], [-0.29, 0.893, 0.07, 0.018], [-0.2, 0.89, 0.034, 0.016], [-0.1, 0.888, 0.02, 0.013], [-0.085, 0.886, 0.01, 0.006]] satisfies Section[]).map(([x, y, wide, deep]): Section => [x!, y! + SADDLE_UP_M, wide!, deep!])),
  );
  for (const side of [-1, 1]) {
    const beside = (from: Vector3, z: number) => at(from.x, from.y, side * z);
    made.add(
      tube(paint, 0.009, beside(PEDAL_AXLE, 0.025), beside(REAR_AXLE, 0.06)), tube(paint, 0.007, beside(SEAT_JOINT, 0.015), beside(REAR_AXLE, 0.06)),
    );
  }
  return made;
}

/** All that turns with the front wheel. */
function handlebars({ paint }: Kit): Group {
  const made = new Group();
  made.add(
    tube(BLACK, 0.016, HEAD_TOP, at(0.335, 0.895)), tube(BLACK, 0.015, at(0.335, 0.895), BAR), tube(BLACK, 0.013, at(BAR.x, BAR.y, -0.2), at(BAR.x, BAR.y, 0.2)),
    tube(paint, 0.016, at(HEAD_BOTTOM.x, HEAD_BOTTOM.y, -0.035), at(HEAD_BOTTOM.x, HEAD_BOTTOM.y, 0.035)),
    // A small computer in front of the bar
    box(BLACK, at(0.485, 0.943), [0.075, 0.014, 0.048], 0.25), box(SCREEN, at(0.4835, 0.9505), [0.06, 0.002, 0.038], 0.25),
    // The headlight, below the bar
    tube(BLACK, 0.02, at(LAMP.x - 0.085, LAMP.y), at(LAMP.x - 0.012, LAMP.y)), ball(LENS, 0.012, 0.019, 0.019, LAMP.x - 0.01, LAMP.y),
  );
  for (const side of [-1, 1]) {
    const beside = (from: Vector3, z: number) => at(from.x, from.y, side * z);
    made.add(
      tube(paint, 0.011, beside(HEAD_BOTTOM, 0.03), beside(FRONT_AXLE, 0.045)),
      new Mesh(new TubeGeometry(new CatmullRomCurve3(
        [[0.43, 0.92], [0.49, 0.918], [0.535, 0.89], [0.54, 0.84], [0.5, 0.795], [0.42, 0.79]].map(([x, y]) => at(x!, y!, side * 0.2)),
      ), 24, 0.013, 8), BLACK),
      ball(BLACK, 0.045, 0.021, 0.017, 0.52, 0.945, side * 0.2), tube(METAL, 0.006, at(0.555, 0.94, side * 0.2), at(0.575, 0.83, side * 0.2)),
    );
  }
  return made;
}

function wheel(): Group {
  const SPOKES = 18;
  const spokes = new InstancedMesh(new CylinderGeometry(0.0016, 0.0016, 0.3, 4).translate(0, 0.15, 0), METAL, SPOKES);
  const place = new Object3D();
  for (let i = 0; i < SPOKES; i++) {
    place.rotation.z = (i / SPOKES) * 2 * Math.PI;
    place.position.z = i % 2 === 0 ? 0.012 : -0.012;
    place.updateMatrix();
    spokes.setMatrixAt(i, place.matrix);
  }
  // A deep rim: the shape of its side goes round the axle.
  const side = [[0.268, 0.004], [0.275, 0.0095], [0.3, 0.0125], [0.316, 0.0115], [0.317, 0], [0.316, -0.0115], [0.3, -0.0125], [0.275, -0.0095], [0.268, -0.004]];
  const rim = new Mesh(new LatheGeometry(side.map(([radius, z]) => new Vector2(radius, z)), 64).rotateX(Math.PI / 2), RIM);
  return new Group().add(ring(RUBBER, WHEEL_M - 0.0135, 0.0135), rim, ring(METAL, 0.024, 0.004, 0.028), ring(METAL, 0.024, 0.004, -0.028), spokes, tube(METAL, 0.016, at(0, 0, -0.045), at(0, 0, 0.045)));
}

const ring = (material: Material, radius: number, thickness: number, z = 0, middle = at(0, 0)): Mesh => {
  const made = new Mesh(new TorusGeometry(radius, thickness, 8, 40), material);
  made.position.set(middle.x, middle.y, z);
  return made;
};

function ball(material: Material, x: number, y: number, z: number, atX = 0, atY = 0, atZ = 0): Mesh {
  const made = new Mesh(new SphereGeometry(1, 20, 14), material);
  made.scale.set(x, y, z);
  made.position.set(atX, atY, atZ);
  return made;
}

function box(material: Material, middle: Vector3, [long, high, wide]: [number, number, number], turn: number): Mesh {
  const made = new Mesh(new BoxGeometry(long, high, wide), material);
  made.position.copy(middle);
  made.rotation.z = turn;
  return made;
}

function tube(material: Material, radius: number, from: Vector3, to: Vector3): Mesh {
  const made = new Mesh(new CylinderGeometry(radius, radius, from.distanceTo(to), 12), material);
  made.position.copy(from).lerp(to, 0.5);
  made.quaternion.setFromUnitVectors(at(0, 1), to.clone().sub(from).normalize());
  return made;
}

/** An arm or leg part that starts at zero and runs along y: distance, radius, and how far it bulges to x. */
const limb = (material: Material, parts: [along: number, radius: number, bulge?: number][], color?: Paint, muscles?: Muscles): Mesh =>
  loft(material, parts.map(([along, radius, bulge = 0]) => [bulge, along, radius, radius]), color, muscles);

/** Turns a limb so that it starts at one joint and points to the next. */
function point(part: Object3D, from: Vector3, to: Vector3): void {
  part.position.copy(from);
  const along = to.clone().sub(from).normalize();
  // First in the plane of the bike, so that the calf stays behind the leg, and then outwards.
  part.rotation.set(Math.asin(along.z), 0, Math.atan2(along.y, along.x) - Math.PI / 2, "ZXY");
}

/** Where the knee or elbow is, if two parts of known length reach from one end to the other. It bends towards `bend`. */
function joint(from: Vector3, to: Vector3, first: number, second: number, bend: Vector3): Vector3 {
  const along = to.clone().sub(from);
  const reach = Math.min(along.length(), first + second);
  along.normalize();
  const middle = (first ** 2 - second ** 2 + reach ** 2) / (2 * reach);
  const out = bend.clone().addScaledVector(along, -bend.dot(along)).normalize();
  return from.clone().addScaledVector(along, middle).addScaledVector(out, Math.sqrt(Math.max(0, first ** 2 - middle ** 2)));
}

type Section = [x: number, y: number, halfWidth: number, halfDepth: number];
type Paint = (along: number, back: number, side: number) => Color;
/** How much thicker a shape is than its oval, at a part of its length and at an angle around it (from minus to plus half a turn). */
type Muscles = (along: number, angle: number) => number;

/** Changes a body from side to side, and from front to back. */
const shaped = (wide: number, deep: number, angle: number) => wide * Math.sin(angle) ** 2 + deep * Math.cos(angle) ** 2;

/** 1 in the middle, and almost 0 at `wide` on both sides. */
const hill = (value: number, middle: number, wide: number) => Math.exp(-(((value - middle) / wide) ** 2) * 2.5);
/** 1 inside, 0 outside, and in between at the edge. */
const slot = (away: number, half: number) => Math.min(1, Math.max(0, (half - Math.abs(away)) / 0.05 + 0.5));

/**
 * A smooth closed shape through oval sections, in the plane of the bike. `color` gets how far along
 * the shape a place is (0 to 1), and how much it faces the back (-1 to 1) and the side (0 to 1).
 */
function loft(material: Material, sections: Section[], color?: Paint, muscles: Muscles = () => 1): Mesh {
  const [RINGS, AROUND] = color ? [110, 48] : [32, 32];
  const middles = new CatmullRomCurve3(sections.map(([x, y]) => at(x, y)));
  const sizes = new CatmullRomCurve3(sections.map(([, , width, depth]) => at(width, depth)));
  const positions: number[] = [];
  const colors: number[] = [];
  const onShape: number[] = [];
  const indices: number[] = [];
  const add = (place: Vector3, along: number, back: number, side: number) => {
    positions.push(...place.toArray());
    onShape.push(along, back, side);
    if (color) colors.push(...color(along, back, side).toArray());
  };
  for (let r = 0; r <= RINGS; r++) {
    const along = r / RINGS;
    const middle = middles.getPoint(along);
    const tangent = middles.getTangent(along);
    const size = sizes.getPoint(along);
    const back = at(-tangent.y, tangent.x);
    for (let a = 0; a < AROUND; a++) {
      const angle = (a / AROUND) * 2 * Math.PI;
      const thick = muscles(along, angle > Math.PI ? angle - 2 * Math.PI : angle);
      add(middle.clone().addScaledVector(back, Math.cos(angle) * size.y * thick).add(at(0, 0, Math.sin(angle) * size.x * thick)), along, Math.cos(angle), Math.abs(Math.sin(angle)));
    }
  }
  /** The outside, with one in `step` of the points in both directions. */
  const outside = (step: number) => {
    const made: number[] = [];
    for (let r = 0; r < RINGS; r += step) {
      for (let a = 0; a < AROUND; a += step) {
        const [i, next, up] = [r * AROUND + a, r * AROUND + ((a + step) % AROUND), step * AROUND];
        made.push(i, next, i + up, next, next + up, i + up);
      }
    }
    return made;
  };
  // Close both ends.
  for (const [r, isEnd] of [[0, false], [RINGS, true]] as const) {
    const centre = positions.length / 3;
    add(middles.getPoint(r / RINGS), r / RINGS, 0, 0);
    for (let a = 0; a < AROUND; a++) {
      const [i, next] = [r * AROUND + a, r * AROUND + ((a + 1) % AROUND)];
      indices.push(centre, ...(isEnd ? [i, next] : [next, i]));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  if (color) geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  if (color) geometry.setAttribute("onShape", new Float32BufferAttribute(onShape, 3));
  geometry.setIndex([...outside(1), ...indices]);
  geometry.computeVertexNormals();
  const made = new Mesh(geometry, material);
  if (color) made.userData.triangles = [1, 2].map((step) => new Uint16BufferAttribute([...outside(step), ...indices], 1));
  return made;
}
