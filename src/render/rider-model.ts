// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  MeshPhongMaterial, Object3D, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Material,
} from "three";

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

const [JERSEY, JERSEY_DARK, BAND] = [new Color(0x1c8a97), new Color(0x125a66), new Color(0xffc53d)];
const plain = (color: number, shininess = 8) => new MeshPhongMaterial({ color, shininess, specular: shininess > 20 ? 0x777777 : 0x111111 });
const SKIN = plain(0xc58f6c);
const SHORTS = plain(0x1b1f27);
const WHITE = plain(0xf1f3f5, 40);
const BLACK = plain(0x17191d, 40);
const RUBBER = plain(0x1d1d1f);
const PAINT = plain(0xd1362f, 90);
const METAL = plain(0xaeb4bb, 90);
const HAIR = plain(0x3a2a20);
const CLOTH = new MeshPhongMaterial({ vertexColors: true, shininess: 8, specular: 0x111111 });
const LIGHT = new MeshPhongMaterial({ color: 0xff2020, emissive: 0xcc0000 });

/** A cyclist on a road bike, made from simple smooth shapes. */
export class RiderModel {
  readonly group = new Group();
  private wheels: Group[];
  private cranks = new Group();
  private upperBody = upperBody();
  private legs: { side: number; phase: number; thigh: Object3D; shin: Object3D; foot: Object3D }[];
  private crankTurn = 0;

  constructor() {
    this.wheels = [REAR_AXLE, FRONT_AXLE].map((axle) => {
      const made = wheel();
      made.position.copy(axle);
      return made;
    });
    this.cranks.position.copy(PEDAL_AXLE);
    this.cranks.add(
      ring(METAL, 0.085, 0.006, 0.045), tube(METAL, 0.012, at(0, 0, -0.07), at(0, 0, 0.07)),
      tube(BLACK, 0.011, at(0, 0, -0.07), at(CRANK_M, 0, -0.075)), tube(BLACK, 0.011, at(0, 0, 0.07), at(-CRANK_M, 0, 0.075)),
      tube(METAL, 0.009, at(CRANK_M, 0, -0.075), at(CRANK_M, 0, -0.15)), tube(METAL, 0.009, at(-CRANK_M, 0, 0.075), at(-CRANK_M, 0, 0.15)),
    );
    this.legs = [{ side: -1, phase: 0 }, { side: 1, phase: Math.PI }].map((leg) => ({ ...leg, thigh: thigh(), shin: shin(), foot: shoe() }));
    this.group.add(...this.wheels, this.cranks, frame(), this.upperBody, arm(-1), arm(1));
    for (const { thigh, shin, foot } of this.legs) this.group.add(thigh, shin, foot);
    this.group.rotation.order = "YZX";
    this.pedal();
  }

  /** `turnedM` is how far the wheels rolled, and `cadenceRpm` how fast the legs turn. */
  move(turnedM: number, cadenceRpm: number, elapsedS: number): void {
    for (const wheel of this.wheels) wheel.rotation.z = -(turnedM / WHEEL_M) % (2 * Math.PI);
    this.crankTurn = (this.crankTurn + (cadenceRpm / 60) * elapsedS * 2 * Math.PI) % (2 * Math.PI);
    this.pedal();
  }

  /** Puts the cranks, feet and legs where they belong at this point of the pedal stroke. */
  private pedal(): void {
    this.cranks.rotation.z = -this.crankTurn;
    // Almost still, as good riders are: a slight roll towards the leg that pushes.
    this.upperBody.rotation.x = 0.014 * Math.cos(this.crankTurn);
    for (const { side, phase, thigh, shin, foot } of this.legs) {
      const turn = this.crankTurn + phase;
      foot.position.set(PEDAL_AXLE.x + CRANK_M * Math.cos(turn), PEDAL_AXLE.y - CRANK_M * Math.sin(turn), side * 0.115);
      foot.rotation.z = -0.12 - 0.17 * Math.sin(turn); // toes down at the bottom
      const ankle = at(-0.115, 0.1).applyAxisAngle(at(0, 0, 1), foot.rotation.z).add(foot.position);
      const hip = at(-0.17, 0.975, side * 0.085);
      const knee = joint(hip, ankle, THIGH_M, SHIN_M, at(1, 0.4));
      point(thigh, hip, knee);
      point(shin, knee, ankle);
    }
  }
}

function upperBody(): Group {
  const body = new Group();
  // From the seat, along the bent back, to the neck: middle of the body, half its width and half its depth.
  const hips = loft(SHORTS, [
    [-0.215, 0.89, 0.05, 0.05], [-0.21, 0.915, 0.135, 0.105], [-0.185, 0.96, 0.168, 0.122], [-0.145, 1.02, 0.158, 0.115], [-0.11, 1.07, 0.13, 0.095],
  ]);
  const jersey = loft(CLOTH, [
    [-0.16, 1.0, 0.13, 0.1], [-0.15, 1.015, 0.162, 0.119], [-0.115, 1.07, 0.15, 0.112], [-0.06, 1.14, 0.147, 0.11], [0.015, 1.22, 0.16, 0.117],
    [0.09, 1.29, 0.175, 0.115], [0.15, 1.345, 0.18, 0.1], [0.195, 1.385, 0.135, 0.078], [0.225, 1.415, 0.068, 0.06], [0.235, 1.425, 0.05, 0.05],
  ], (along, back, side) => {
    if (along > 0.55 && along < 0.63) return BAND;
    const isPocket = back > 0.45 && along > 0.1 && along < 0.27;
    return side > 0.88 || isPocket || along > 0.93 ? JERSEY_DARK : JERSEY;
  });
  body.add(hips, jersey);
  body.add(loft(SKIN, [[0.2, 1.39, 0.052, 0.052], [0.25, 1.44, 0.052, 0.054], [0.3, 1.49, 0.053, 0.056], [0.32, 1.52, 0.04, 0.04]]));

  const head = new Group();
  head.position.set(0.345, 1.555, 0);
  head.rotation.z = -0.12; // looking along the road
  head.add(
    ball(SKIN, 0.093, 0.105, 0.075), ball(SKIN, 0.055, 0.05, 0.05, 0.02, -0.062), // face and chin
    ball(SKIN, 0.016, 0.018, 0.011, 0.096, -0.018), // nose
    ball(SKIN, 0.017, 0.026, 0.009, -0.008, -0.012, -0.077), ball(SKIN, 0.017, 0.026, 0.009, -0.008, -0.012, 0.077),
    ball(HAIR, 0.078, 0.072, 0.073, -0.028, -0.012),
    ball(BLACK, 0.045, 0.02, 0.071, 0.06, 0.014), // glasses
    helmet(),
  );
  body.add(head);
  return body;
}

function helmet(): Group {
  const made = new Group();
  const shell = new Mesh(new SphereGeometry(1, 28, 14, 0, 2 * Math.PI, 0, Math.PI * 0.53), WHITE);
  shell.scale.set(0.135, 0.105, 0.093);
  const rim = new Mesh(new TorusGeometry(1, 0.05, 8, 32).rotateX(Math.PI / 2), BLACK);
  rim.scale.set(0.133, 0.12, 0.091);
  made.add(shell, rim);
  // Long dark openings from front to back.
  for (const angle of [-0.95, -0.48, 0, 0.48, 0.95]) {
    const vent = ball(BLACK, 0.098 - 0.02 * Math.abs(angle), 0.034, 0.0095, 0, 0.073 * Math.cos(angle), 0.063 * Math.sin(angle));
    vent.rotation.x = angle;
    made.add(vent);
  }
  made.position.set(-0.012, 0.03, 0);
  made.rotation.z = 0.06;
  return made;
}

/** An arm that rests on the brake hood. `side` is -1 for left and 1 for right. */
function arm(side: number): Group {
  const shoulder = at(0.15, 1.325, side * 0.15);
  const wrist = at(0.455, 0.995, side * 0.2);
  const elbow = joint(shoulder, wrist, UPPER_ARM_M, FOREARM_M, at(-0.4, -0.6, side * 0.55));
  const upper = new Group().add(
    limb(CLOTH, [[-0.04, 0.012], [-0.025, 0.044], [0.015, 0.06], [0.08, 0.055], [0.17, 0.05], [0.185, 0.044]], () => JERSEY),
    limb(SKIN, [[0.12, 0.035], [0.17, 0.042], [0.23, 0.038], [0.28, 0.036], [0.305, 0.02]]),
  );
  const lower = limb(SKIN, [[-0.025, 0.02], [0, 0.036], [0.07, 0.039], [0.16, 0.031], [0.25, 0.025], [0.27, 0.018]]);
  point(upper, shoulder, elbow);
  point(lower, elbow, wrist);
  const hand = new Group().add(
    ball(BLACK, 0.05, 0.024, 0.036), ball(BLACK, 0.026, 0.034, 0.032, 0.036, -0.022), // the back of the hand, and curled fingers
    ball(SKIN, 0.017, 0.022, 0.028, 0.05, -0.036), ball(BLACK, 0.032, 0.014, 0.013, 0.018, -0.008, -side * 0.036),
  );
  hand.position.set(0.488, 0.985, side * 0.2);
  hand.rotation.z = -0.2;
  return new Group().add(upper, lower, hand);
}

const thigh = (): Object3D => new Group().add(
  limb(SHORTS, [[-0.06, 0.04], [-0.03, 0.082], [0.02, 0.094], [0.1, 0.09], [0.2, 0.077], [0.255, 0.07], [0.262, 0.06]]),
  limb(SKIN, [[0.2, 0.055], [0.25, 0.066], [0.33, 0.056], [0.39, 0.053], [0.43, 0.047], [0.455, 0.02]]),
);

// The third number moves the muscle of the calf backwards.
const shin = (): Object3D => new Group().add(
  limb(SKIN, [[-0.03, 0.025], [0, 0.048], [0.06, 0.05, 0.006], [0.12, 0.054, 0.014], [0.2, 0.045, 0.01], [0.27, 0.034], [0.32, 0.02]]),
  limb(WHITE, [[0.265, 0.03], [0.27, 0.041, 0.003], [0.33, 0.034], [0.385, 0.032], [0.405, 0.012]]),
);

/** Its zero point is the pedal, under the ball of the foot. */
function shoe(): Object3D {
  const made = new Group();
  made.add(
    loft(WHITE, [[-0.165, 0.045, 0.014, 0.02], [-0.155, 0.05, 0.029, 0.034], [-0.11, 0.057, 0.034, 0.041], [-0.04, 0.047, 0.041, 0.034], [0.03, 0.036, 0.046, 0.024], [0.075, 0.032, 0.035, 0.018], [0.09, 0.03, 0.012, 0.008]]),
    loft(BLACK, [[-0.165, 0.016, 0.02, 0.006], [-0.15, 0.016, 0.033, 0.009], [-0.04, 0.014, 0.034, 0.008], [0.03, 0.013, 0.046, 0.009], [0.085, 0.018, 0.025, 0.007]]),
  );
  return made;
}

function frame(): Group {
  const made = new Group();
  made.add(
    tube(PAINT, 0.02, PEDAL_AXLE, HEAD_BOTTOM), tube(PAINT, 0.015, SEAT_JOINT, HEAD_TOP.clone().lerp(HEAD_BOTTOM, 0.2)),
    tube(PAINT, 0.016, PEDAL_AXLE, SEAT_JOINT), tube(PAINT, 0.021, HEAD_BOTTOM, HEAD_TOP),
    tube(BLACK, 0.0135, SEAT_JOINT, at(-0.225, 0.87)), tube(BLACK, 0.016, HEAD_TOP, at(0.335, 0.895)), tube(BLACK, 0.015, at(0.335, 0.895), BAR),
    ball(LIGHT, 0.012, 0.024, 0.015, -0.232, 0.825),
    // The bottle
    tube(WHITE, 0.034, at(0.07, 0.445), at(0.19, 0.565)), tube(BLACK, 0.02, at(0.19, 0.565), at(0.215, 0.59)),
    // The chain and the small gears
    ring(METAL, 0.04, 0.012, 0.045, REAR_AXLE), tube(RUBBER, 0.004, at(-0.5, 0.38, 0.045), at(-0.06, 0.365, 0.045)), tube(RUBBER, 0.004, at(-0.5, 0.3, 0.045), at(-0.06, 0.195, 0.045)),
    loft(BLACK, [[-0.36, 0.893, 0.03, 0.01], [-0.345, 0.895, 0.068, 0.017], [-0.29, 0.893, 0.07, 0.018], [-0.2, 0.89, 0.034, 0.016], [-0.1, 0.888, 0.02, 0.013], [-0.085, 0.886, 0.01, 0.006]]),
    tube(BLACK, 0.013, at(BAR.x, BAR.y, -0.2), at(BAR.x, BAR.y, 0.2)),
  );
  for (const side of [-1, 1]) {
    const beside = (from: Vector3, z: number) => at(from.x, from.y, side * z);
    made.add(
      tube(PAINT, 0.009, beside(PEDAL_AXLE, 0.025), beside(REAR_AXLE, 0.06)), tube(PAINT, 0.007, beside(SEAT_JOINT, 0.015), beside(REAR_AXLE, 0.06)),
      tube(PAINT, 0.011, beside(HEAD_BOTTOM, 0.03), beside(FRONT_AXLE, 0.045)),
      new Mesh(new TubeGeometry(new CatmullRomCurve3(
        [[0.43, 0.92], [0.49, 0.918], [0.535, 0.89], [0.54, 0.84], [0.5, 0.795], [0.42, 0.79]].map(([x, y]) => at(x!, y!, side * 0.2)),
      ), 24, 0.013, 8), BLACK),
      ball(BLACK, 0.045, 0.021, 0.017, 0.52, 0.945, side * 0.2), tube(METAL, 0.006, at(0.555, 0.94, side * 0.2), at(0.575, 0.83, side * 0.2)),
    );
  }
  made.add(tube(PAINT, 0.016, at(HEAD_BOTTOM.x, HEAD_BOTTOM.y, -0.035), at(HEAD_BOTTOM.x, HEAD_BOTTOM.y, 0.035)));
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
  const rim = ring(BLACK, 0.302, 0.014);
  rim.scale.z = 0.7;
  return new Group().add(ring(RUBBER, WHEEL_M - 0.014, 0.014), rim, spokes, tube(METAL, 0.016, at(0, 0, -0.045), at(0, 0, 0.045)));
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

function tube(material: Material, radius: number, from: Vector3, to: Vector3): Mesh {
  const made = new Mesh(new CylinderGeometry(radius, radius, from.distanceTo(to), 12), material);
  made.position.copy(from).lerp(to, 0.5);
  made.quaternion.setFromUnitVectors(at(0, 1), to.clone().sub(from).normalize());
  return made;
}

/** An arm or leg part that starts at zero and runs along y: distance, radius, and how far it bulges to x. */
const limb = (material: Material, parts: [along: number, radius: number, bulge?: number][], color?: () => Color): Mesh =>
  loft(material, parts.map(([along, radius, bulge = 0]) => [bulge, along, radius, radius]), color);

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

/**
 * A smooth closed shape through oval sections, in the plane of the bike. `color` gets how far along
 * the shape a place is (0 to 1), and how much it faces the back (-1 to 1) and the side (0 to 1).
 */
function loft(material: Material, sections: Section[], color?: (along: number, back: number, side: number) => Color): Mesh {
  const [RINGS, AROUND] = [color ? 60 : 24, 24];
  const middles = new CatmullRomCurve3(sections.map(([x, y]) => at(x, y)));
  const sizes = new CatmullRomCurve3(sections.map(([, , width, depth]) => at(width, depth)));
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const add = (place: Vector3, along: number, back: number, side: number) => {
    positions.push(...place.toArray());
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
      add(middle.clone().addScaledVector(back, Math.cos(angle) * size.y).add(at(0, 0, Math.sin(angle) * size.x)), along, Math.cos(angle), Math.abs(Math.sin(angle)));
      if (r === RINGS) continue;
      const [i, next] = [r * AROUND + a, r * AROUND + ((a + 1) % AROUND)];
      indices.push(i, next, i + AROUND, next, next + AROUND, i + AROUND);
    }
  }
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
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}
