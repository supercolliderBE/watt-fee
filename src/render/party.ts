// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Euler, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, Points, PointsMaterial, Quaternion, Vector3,
} from "three";
import type { Occasion, TrophyShape } from "../core/ride/prize.ts";
import type { TreatKind } from "../world/roadside.ts";
import { glowPicture } from "./lamps.ts";
import { picture, write } from "./picture.ts";
import { modelOf, put, treatModel } from "./treats.ts";
import { trophyModel } from "./trophies.ts";

// A party around the rider, for everything that they finish. It moves along with them, because some ride on.
// In here x is ahead, y is up and z is to the right, all in metres from the rider.

export interface PartyPlan {
  occasion: Occasion;
  /** The snacks of this country. */
  snacks: readonly TreatKind[];
  trophy?: TrophyShape | undefined;
  /** What the jury says. */
  score?: string | undefined;
}

const LASTS_S: Record<Occasion, number> = { route: 10, ride: 10, test: 10, week: 12, collection: 16 };
const LEAVE_S = 0.8; // everything shrinks away at the end
const ROAD_Z = -1.5; // the middle of the road, seen from the rider
const RAIN = { count: 45, sizeM: 0.42, overS: 5, gravity: 7, bounce: 0.55, staysS: 4.5 };
const DANCER = { sizeM: 2.9, x: 9, z: ROAD_Z - 3.4 };
const WAVE = { each: 7, sizeM: 1.15, fromX: 4, apartM: 2.8, aside: 3.3, jumpM: 1.5 };
const CONGA = { count: 9, sizeM: 1.1, x: 12.5, apartM: 1.7, speed: 1.6 };
const TROPHY = { sizeM: 1.75, x: 8.5 };
const FIREWORKS = { bursts: 9, sparks: 90, everyS: 1.35, burnsS: 2, speed: 9 };
const SPARK_COLORS = [[1, 0.05, 0.1], [1, 0.45, 0.02], [0.05, 0.75, 0.2], [0.75, 0.05, 0.9], [1, 0.85, 0.1]] as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** Goes to 1, a bit past it, and back, like jelly. */
const pop = (s: number) => (s <= 0 ? 0 : 1 - Math.exp(-6 * s) * Math.cos(11 * s));

/** One thing that is going on. It gets the time since the party began. */
type Act = (seconds: number) => void;

export class Party {
  readonly group = new Group();
  private acts: Act[] = [];
  /** What was made for this party only. */
  private own: { dispose(): void }[] = [];
  private seconds = 0;
  private lastsS = 0;
  /** Snacks are made once, and used again at the next party. */
  private models = new Map<TreatKind, Group>();

  get isOn(): boolean {
    return this.seconds < this.lastsS;
  }

  start({ occasion, snacks, trophy, score }: PartyPlan): void {
    this.clear();
    this.seconds = 0;
    this.lastsS = LASTS_S[occasion];
    const kinds = [...snacks];
    this.addRain(kinds);
    if (occasion === "week") this.addWave(kinds);
    else if (occasion === "collection") {
      this.addConga(kinds);
      this.addFireworks();
    }
    if (trophy) this.addTrophy(trophy);
    if (occasion !== "week") this.addDancer(kinds[Math.floor(Math.random() * kinds.length)]!, score);
    this.group.traverse((part) => (part.castShadow = part instanceof Mesh));
  }

  /** Goes on to the end of the party, where everything leaves. */
  stop(): void {
    if (this.isOn) this.seconds = Math.max(this.seconds, this.lastsS - LEAVE_S);
  }

  update(elapsedS: number): void {
    if (this.lastsS === 0) return;
    this.seconds += elapsedS;
    if (!this.isOn) return this.clear();
    for (const act of this.acts) act(this.seconds);
  }

  private clear(): void {
    this.group.clear();
    for (const made of this.own) made.dispose();
    this.own = [];
    this.acts = [];
    this.lastsS = 0;
  }

  /** From 1 to 0 in the last moments. */
  private staying(seconds: number): number {
    return clamp01((this.lastsS - seconds) / LEAVE_S);
  }

  private snack(kind: TreatKind): Group {
    const model = this.models.get(kind) ?? treatModel(kind, 1);
    this.models.set(kind, model);
    return model.clone();
  }

  /** Small snacks fall down and bounce on the road. */
  private addRain(kinds: TreatKind[]): void {
    for (const [which, kind] of kinds.entries()) {
      const count = Math.ceil(RAIN.count / kinds.length);
      const drops = Array.from({ length: count }, () => ({
        x: 2.6 + 13 * Math.random(), z: ROAD_Z + 8 * (Math.random() - 0.5), fromM: 7 + 3 * Math.random(), atS: 0.2 + RAIN.overS * Math.random() + 0.1 * which,
        turn: 2 * Math.PI * Math.random(), spin: 5 * (Math.random() - 0.5), sizeM: RAIN.sizeM * (0.7 + 0.6 * Math.random()),
      }));
      const model = this.snack(kind);
      model.updateMatrixWorld(true);
      const shapes: { mesh: InstancedMesh; base: Matrix4 }[] = [];
      model.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        const mesh = new InstancedMesh(part.geometry as BufferGeometry, part.material, count);
        mesh.frustumCulled = false; // it is measured before anything falls
        shapes.push({ mesh, base: part.matrixWorld.clone() });
        this.group.add(mesh);
        this.own.push(mesh);
      });
      const [place, turned, size, matrix] = [new Vector3(), new Quaternion(), new Vector3(), new Matrix4()];
      this.acts.push((seconds) => {
        drops.forEach((drop, i) => {
          const s = seconds - drop.atS;
          const { heightM, squash, isFlying } = bounced(s, drop.fromM);
          const lying = clamp01((RAIN.staysS - s) / 0.4) * this.staying(seconds);
          const sizeM = s < 0 ? 0 : drop.sizeM * lying;
          const tumble = isFlying ? 0.5 * Math.sin(s * drop.spin * 2) : 0;
          matrix.compose(place.set(drop.x, heightM, drop.z), turned.setFromEuler(new Euler(tumble, drop.turn + s * drop.spin, tumble)), size.set(sizeM * (1 + squash), sizeM * (1 - squash), sizeM * (1 + squash)));
          for (const { mesh, base } of shapes) mesh.setMatrixAt(i, matrix.clone().multiply(base));
        });
        for (const { mesh } of shapes) mesh.instanceMatrix.needsUpdate = true;
      });
    }
  }

  /** A giant snack that dances, badly. With a score it is the jury. */
  private addDancer(kind: TreatKind, score?: string): void {
    const dancer = this.snack(kind);
    if (score) {
      const face = picture(384, 256, (pen) => {
        pen.fillStyle = "#fffdf5";
        pen.fillRect(0, 0, 384, 256);
        pen.strokeStyle = "#d8324a";
        pen.lineWidth = 18;
        pen.strokeRect(12, 12, 360, 232);
        write(pen, score, 192, 138, 170, "#d8324a", 320);
      });
      const board = modelOf((group) => {
        put(group, new CylinderGeometry(0.015, 0.015, 0.6, 8), 0xb98a56, [0, 0.3, 0]);
        put(group, new BoxGeometry(0.48, 0.32, 0.03), face, [0, 0.68, 0]);
      }, 1);
      board.position.set(-0.3, 0.3, 0.72); // beside its face, over the road
      dancer.add(board);
      this.own.push(face, face.map!, ...geometriesOf(board));
    }
    this.group.add(dancer);
    this.acts.push((seconds) => {
      const s = seconds - 0.5;
      const beat = s * 2 * Math.PI * 1.1;
      const squash = 0.13 * Math.sin(2 * beat);
      const size = DANCER.sizeM * pop(s) * this.staying(seconds) || 1e-4;
      dancer.scale.set(size * (1 + squash), size * (1 - squash), size * (1 + squash));
      dancer.position.set(DANCER.x, 0.45 * Math.abs(Math.sin(beat)), DANCER.z + 0.35 * Math.sin(beat / 2));
      // Every few seconds it spins around once. A jury never turns its back.
      const spin = score ? 0 : clamp01((s % 3.6) - 2.6);
      dancer.rotation.set(0.2 * Math.sin(beat), 0.3 * Math.sin(beat / 2) + 0.4 + 2 * Math.PI * spin * spin * (3 - 2 * spin), 0);
    });
  }

  /** Snacks on both sides of the road jump up one after the other. */
  private addWave(kinds: TreatKind[]): void {
    for (const side of [-1, 1]) {
      for (let i = 0; i < WAVE.each; i++) {
        const fan = this.snack(kinds[i % kinds.length]!);
        const x = WAVE.fromX + i * WAVE.apartM;
        fan.rotation.y = -side * 0.5; // they look at the rider
        this.group.add(fan);
        this.acts.push((seconds) => {
          const s = seconds - 0.3 - 0.1 * i;
          const jump = Math.max(0, Math.sin(seconds * 3.4 - i * 0.75)) ** 2;
          const size = WAVE.sizeM * pop(s) * this.staying(seconds) || 1e-4;
          fan.scale.set(size * (1 - 0.15 * jump), size * (1 + 0.3 * jump), size * (1 - 0.15 * jump));
          fan.position.set(x, WAVE.jumpM * jump, ROAD_Z + side * WAVE.aside);
        });
      }
    }
  }

  /** A line of snacks that dances across the road, and back. */
  private addConga(kinds: TreatKind[]): void {
    for (let i = 0; i < CONGA.count; i++) {
      const dancer = this.snack(kinds[i % kinds.length]!);
      this.group.add(dancer);
      this.acts.push((seconds) => {
        const beat = seconds * 5 - i * 0.6;
        const size = CONGA.sizeM * clamp01(seconds * 2) * this.staying(seconds) || 1e-4;
        dancer.scale.setScalar(size);
        const z = ROAD_Z + 9 * Math.sin((seconds * CONGA.speed - i * CONGA.apartM) / 9 - 0.4);
        dancer.position.set(CONGA.x + 0.4 * Math.sin(beat), 0.35 * Math.abs(Math.sin(beat)), z);
        dancer.rotation.set(0.28 * Math.sin(beat), 0, 0);
      });
    }
  }

  private addTrophy(shape: TrophyShape): void {
    const trophy = trophyModel(shape, 1);
    this.group.add(trophy);
    this.own.push(...geometriesOf(trophy));
    this.acts.push((seconds) => {
      const s = seconds - 1.2;
      trophy.scale.setScalar(TROPHY.sizeM * pop(s) * this.staying(seconds) || 1e-4);
      trophy.position.set(TROPHY.x, 0, ROAD_Z + 0.4);
      trophy.rotation.y = 0.9 * Math.sin(s * 0.9); // it shows its sides, but its eyes stay in the picture
    });
  }

  private addFireworks(): void {
    const glow = glowPicture();
    const material = new PointsMaterial({ size: 1.8, alphaMap: glow, alphaTest: 0.02, vertexColors: true, transparent: true, depthWrite: false, fog: false });
    this.own.push(material, glow);
    for (let burst = 0; burst < FIREWORKS.bursts; burst++) {
      const from = new Vector3(24 + 14 * Math.random(), 9 + 6 * Math.random(), ROAD_Z + 26 * (Math.random() - 0.5));
      const color = SPARK_COLORS[burst % SPARK_COLORS.length]!;
      const ways = Array.from({ length: FIREWORKS.sparks }, () => new Vector3().randomDirection().multiplyScalar(FIREWORKS.speed * (0.75 + 0.25 * Math.random())));
      const geometry = new BufferGeometry();
      const [places, colors] = [new Float32BufferAttribute(ways.length * 3, 3), new Float32BufferAttribute(ways.length * 4, 4)];
      geometry.setAttribute("position", places);
      geometry.setAttribute("color", colors);
      const sparks = new Points(geometry, material);
      sparks.frustumCulled = false;
      this.group.add(sparks);
      this.own.push(geometry);
      this.acts.push((seconds) => {
        const s = seconds - 0.8 - burst * FIREWORKS.everyS;
        sparks.visible = s > 0 && s < FIREWORKS.burnsS;
        if (!sparks.visible) return;
        const far = (1 - Math.exp(-2.2 * s)) / 2.2; // the air slows them down
        const bright = (1 - s / FIREWORKS.burnsS) ** 1.5;
        ways.forEach((way, i) => {
          places.setXYZ(i, from.x + way.x * far, from.y + way.y * far - 1.6 * s * s, from.z + way.z * far);
          colors.setXYZW(i, color[0], color[1], color[2], Math.min(1, 1.6 * bright)); // not added to the sky, or they would be white by day
        });
        places.needsUpdate = colors.needsUpdate = true;
      });
    }
  }
}

function geometriesOf(group: Group): BufferGeometry[] {
  const found: BufferGeometry[] = [];
  group.traverse((part) => part instanceof Mesh && found.push(part.geometry as BufferGeometry));
  return found;
}

/** Where something is, `s` seconds after it was dropped from `fromM`. Every bounce is lower, and it is flat for a moment when it lands. */
export function bounced(s: number, fromM: number): { heightM: number; squash: number; isFlying: boolean } {
  if (s <= 0) return { heightM: fromM, squash: 0, isFlying: true };
  let landedS = Math.sqrt((2 * fromM) / RAIN.gravity);
  if (s < landedS) return { heightM: fromM - (RAIN.gravity * s * s) / 2, squash: 0, isFlying: true };
  let speed = RAIN.gravity * landedS;
  for (let i = 0; i < 6; i++) {
    speed *= RAIN.bounce;
    const flightS = (2 * speed) / RAIN.gravity;
    const t = s - landedS;
    if (t < flightS) return { heightM: speed * t - (RAIN.gravity * t * t) / 2, squash: 0.35 * RAIN.bounce ** i * Math.exp(-t * 14), isFlying: i < 2 };
    landedS += flightS;
  }
  return { heightM: 0, squash: 0, isFlying: false };
}
