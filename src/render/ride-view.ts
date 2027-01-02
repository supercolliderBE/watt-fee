// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DirectionalLight, Fog, FogExp2, HemisphereLight, Matrix4, PCFShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer,
} from "three";
import type { Graphics } from "../core/graphics.ts";
import type { Look } from "../core/profile.ts";
import { weatherAt, type Weather, type WeatherChoice } from "../core/ride/weather.ts";
import { sunAt, sunBetween, type Sun, type TimeOfDay } from "../core/ride/day.ts";
import type { Ride, Rider } from "../core/ride/ride.ts";
import type { RoadPoint } from "../core/route/route.ts";
import type { World } from "../world/generate.ts";
import { daylightAt, overcast, type Daylight } from "./daylight.ts";
import { useLayer } from "./depth-layers.ts";
import { DETAIL, type Detail } from "./detail.ts";
import { FarLand } from "./far-land.ts";
import type { CloseUp } from "./close-up.ts";
import { FAR_M, landMaterial, Landscape } from "./landscape.ts";
import { Lens } from "./lens.ts";
import { Party, type PartyPlan } from "./party.ts";
import { Precipitation } from "./precipitation.ts";
import type { RiderBody } from "./rider-body.ts";
import { RiderModel } from "./rider-model.ts";
import { shineStreetLamps } from "./lamps.ts";
import { LIT } from "./roadside.ts";
import { grainTexture } from "./shading.ts";
import { slopeView } from "./slope-view.ts";
import { Sky } from "./sky.ts";
import { SpeedBlur } from "./speed-blur.ts";
import { mirrorSky } from "./shine.ts";
import { landmarkModels } from "./landmarks.ts";
import { VolcanoSmoke } from "./volcano-smoke.ts";
import { OUTSIDE } from "./weathered.ts";
import { soilOf } from "./region-land.ts";

// The world uses east, north and height. In Three.js, x is east, y is up and z is south.

const VIEW_M = FAR_M;
// The camera is right behind the rider, and close.
const SLOPE_S = 1.6; // for the camera to follow a new slope
const CAMERA_CLEAR_M = 0.7; // above the land
const WIDE = 66; // degrees, from top to bottom
const WIDER = 9; // more at full speed
const [CALM_MPS, FAST_MPS] = [6, 18]; // between these speeds, the view gets wider and its sides blur
const BEND_M = 5; // a bend is measured this far before and after the rider
const SHAKE_M = { tarmac: 0, gravel: 0.004, cobbles: 0.008 };
const CLEAR_AIR = 1 / 7_500; // the haze over real land: mountains far away are pale

const GLIDE_MS = 5000; // to another time of day
const WEATHER_S = 7; // for the weather to go from one kind to another
const SNOWS_BELOW_TREE_LINE_M = 500;
const EVERYWHERE_M = -1000;
const RAIN_HAZE = 4.5; // times more than on a clear day
const ANCHOR_M = 200;
const UP = new Vector3(0, 1, 0);

const READY_S = 0.7; // before a bend, riders get ready for it
const FROM_EDGE_M = 0.9; // riders stay this far from the edge of the road

/** Draws a ride. It only reads the ride and the world, and decides nothing. */
export class RideView {
  private renderer = new WebGLRenderer({ antialias: true });
  private scene = new Scene();
  private nothing = new Scene();
  private detail: Detail;
  private sky: Sky;
  private farLand: FarLand | undefined;
  private smoke: VolcanoSmoke | undefined;
  private sun = new DirectionalLight();
  private around = new HemisphereLight();
  private fog: Fog | FogExp2;
  /** Shadow pixels are counted from this place. */
  private anchor = new Vector3(Infinity, 0, 0);
  private timeOfDay: TimeOfDay;
  private weatherChoice: WeatherChoice;
  private weatherSeed: number;
  private world: World;
  private precipitation = new Precipitation();
  /** Follows the weather slowly, also when the rider chooses another. */
  private shownWeather: Weather;
  private snowFromM: number;
  /** From 0 in a tunnel to 1 outside. */
  private outside = 1;
  /** From 0 for rain to 1 for snow, where the rider is. */
  private snowPart = 0;
  private shownSun: Sun = { up: 0, towards: 0 };
  private glide: { from: Sun; startMs: number } | undefined;
  private camera = new PerspectiveCamera(WIDE, 1, 0.5, VIEW_M);
  private landscape: Landscape;
  private ride: Ride;
  /** Headings are smoothed, for roads that turn back sharply. */
  private riders: { rider: Rider; model: RiderModel; heading: number }[];
  private cameraHeading: number;
  /** The slope that the camera is set for. It follows slowly, so that short bumps do not move it. */
  private cameraPercent: number | undefined;
  private party = new Party();
  private blur = new SpeedBlur();
  private lens: Lens | undefined;
  /** Whether the graphics card knows everything that can come during a ride. */
  private isWarm = false;
  /** From 0 to 1. It follows the speed slowly, so that the view never jumps. */
  private rush = 0;

  constructor(parent: HTMLElement, ride: Ride, world: World, routeName: string, sprintW: number, look: Look, timeOfDay: TimeOfDay, weather: WeatherChoice, weatherSeed: number, graphics: Graphics, closeUp?: CloseUp, body?: RiderBody) {
    this.detail = DETAIL[graphics];
    this.weatherSeed = weatherSeed;
    this.timeOfDay = timeOfDay;
    this.weatherChoice = weather;
    this.shownWeather = weatherAt(weather, weatherSeed, ride.elapsedS);
    this.world = world;
    this.snowFromM = this.snowLineM;
    this.ride = ride;
    parent.append(this.renderer.domElement);
    this.renderer.autoClear = false; // the sky is drawn first, and the world over it
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false; // see drawShadows()
    this.scene.matrixWorldAutoUpdate = false;
    this.renderer.shadowMap.type = PCFShadowMap;
    const { shadow } = this.sun;
    Object.assign(shadow.camera, { near: 1, far: 600 });
    this.sizeShadows();
    shadow.normalBias = 0.05;
    this.sun.castShadow = true;
    this.scene.add(this.sun, this.sun.target, this.around);
    const grain = grainTexture(this.renderer.capabilities.getMaxAnisotropy());
    const { land } = world;
    this.sky = new Sky(!land.ground, this.detail.clouds, weatherSeed);
    if (land.ground) {
      const fog = (this.fog = new FogExp2(0, CLEAR_AIR));
      this.farLand = new FarLand(land, landMaterial(grain, { value: 0 }, land.hasLimestone, undefined, soilOf(land.region)), this.sun, this.around, fog);
      if (world.landmarks.length > 0) {
        const { near, far } = landmarkModels(world.landmarks, closeUp?.houses);
        this.scene.add(near);
        this.farLand.scene.add(far);
      }
      if (land.volcano) {
        this.smoke = new VolcanoSmoke(land.volcano, VIEW_M);
        this.scene.add(this.smoke.near);
        this.farLand.scene.add(this.smoke.far);
      }
    } else this.fog = new Fog(0, 250, VIEW_M); // hides where the made-up land ends
    this.scene.fog = this.fog;
    this.landscape = new Landscape(world, grain, routeName, this.detail, closeUp);
    this.scene.add(this.landscape.group, this.precipitation.group, this.party.group);
    this.riders = ride.riders.map((rider) => ({ rider, model: new RiderModel(sprintW, look, body), heading: ride.roadAt(rider).heading }));
    this.cameraHeading = this.riders[0]!.heading;
    for (const { model } of this.riders) {
      this.scene.add(model.group);
      model.group.traverse((part) => (part.castShadow = true));
    }
    this.setSteps();
    this.setLens();
    this.resize();
    window.addEventListener("resize", this.resize);
  }

  private resize = () => {
    this.renderer.setPixelRatio(Math.min(this.detail.mostPixels, window.devicePixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  };

  private setSteps(): void {
    this.farLand?.setStep(this.detail.farStep);
    for (const { model } of this.riders) model.setStep(this.detail.riderStep);
  }

  private setLens(): void {
    this.isWarm = false; // what is drawn with a lens, is another kind of picture
    this.lens?.dispose();
    this.lens = this.detail.contactSamples > 0 ? new Lens(this.detail.contactSamples) : undefined;
  }

  private sizeShadows(): void {
    const { shadowM, shadowPixels } = this.detail;
    const { shadow } = this.sun;
    shadow.mapSize.set(shadowPixels, shadowPixels);
    shadow.map?.dispose(); // the next picture makes one of the new size
    shadow.map = null;
    Object.assign(shadow.camera, { left: -shadowM, right: shadowM, bottom: -shadowM, top: shadowM });
    shadow.camera.updateProjectionMatrix();
  }

  /** Draws more or less from the next picture on, also during a ride. */
  setGraphics(graphics: Graphics): void {
    this.detail = DETAIL[graphics];
    this.sizeShadows();
    this.landscape.setDetail(this.detail);
    this.sky.setDetail(this.detail.clouds);
    this.setSteps();
    this.setLens();
    this.resize();
  }

  /** Only as sharp as at this level, which hardly shows. The rest stays, so that nothing jumps beside a rider. */
  setSharpness(graphics: Graphics): void {
    this.detail = { ...this.detail, mostPixels: DETAIL[graphics].mostPixels };
    this.resize();
  }

  /** The light glides to another time, also during a pause. */
  setTimeOfDay(time: TimeOfDay): void {
    this.timeOfDay = time;
    this.glide = { from: this.shownSun, startMs: performance.now() };
  }

  /** The sky and the road change slowly, as with a real shower. */
  setWeather(weather: WeatherChoice): void {
    this.weatherChoice = weather;
  }

  /** Snacks fall from the sky. */
  celebrate(plan: PartyPlan): void {
    this.party.start(plan);
  }

  stopParty(): void {
    this.party.stop();
  }

  /** How hard it rains or snows now, from 0 to 1. */
  get falling(): number {
    return this.shownWeather.falling;
  }

  /** How much rain there is to hear: snow is silent, and a tunnel is dry. */
  get rain(): number {
    return this.shownWeather.falling * this.outside * (1 - this.snowPart);
  }

  /** Above this height, it snows instead of raining. */
  private get snowLineM(): number {
    if (this.weatherChoice === "snow") return EVERYWHERE_M;
    const { ground } = this.world.land;
    return ground ? ground.treeLineM - SNOWS_BELOW_TREE_LINE_M : 1e4;
  }

  /** Where the sun is now, or on its way to. */
  get sunNow(): Sun {
    const sun = sunAt(this.timeOfDay, this.ride.elapsedS);
    if (!this.glide) return sun;
    const part = (performance.now() - this.glide.startMs) / GLIDE_MS;
    if (part < 1) return sunBetween(this.glide.from, sun, part * part * (3 - 2 * part));
    this.glide = undefined;
    return sun;
  }

  /** To the right of the middle of the road. On a narrow road closer to it, but on the right side. */
  private offsetOf({ position: { offsetM, distanceM } }: Ride["riders"][number]): number {
    return Math.sign(offsetM) * Math.min(Math.abs(offsetM), Math.max(0.4, this.world.street.halfNear(distanceM) - FROM_EDGE_M));
  }

  /** `elapsedS` is the time since the last drawing, for the turning legs: 0 in a pause. For the weather, `passedS` goes on. */
  draw(elapsedS: number, passedS = elapsedS): void {
    const { ride } = this;
    for (const shown of this.riders) {
      const { rider, model } = shown;
      const distanceM = this.ride.shownDistanceM(rider);
      const here = ride.shownAt(rider);
      shown.heading = turnTowards(shown.heading, here.heading, elapsedS * 8);
      const { east, north } = beside({ ...here, heading: shown.heading }, this.offsetOf(rider));
      const shakeM = SHAKE_M[this.ride.surfaceAt(rider)] * Math.min(1, rider.speedMps / 6);
      model.group.position.set(east, here.height + shakeM * (Math.sin(distanceM * 23) + Math.sin(distanceM * 41 + 1)), -north);
      model.group.rotation.y = shown.heading;
      model.group.rotation.z = Math.atan(here.gradientPercent / 100);
      const bendAt = (aheadM: number) => {
        const turn = ride.shownAt(rider, aheadM + BEND_M).heading - ride.shownAt(rider, aheadM - BEND_M).heading;
        return Math.atan2(Math.sin(turn), Math.cos(turn)) / (2 * BEND_M);
      };
      model.move({
        turnedM: distanceM, speedMps: rider.speedMps, powerW: rider.powerW ?? 0, cadenceRpm: rider.cadenceRpm ?? 0,
        gradientPercent: here.gradientPercent, bend: bendAt(0), bendSoon: bendAt(rider.speedMps * READY_S),
      }, elapsedS);
    }
    const { model, heading } = this.riders[0]!;
    this.party.group.position.copy(model.group.position);
    this.party.group.rotation.set(0, heading, model.group.rotation.z, "YZX");
    this.party.update(passedS);
    const followed = ride.riders[0]!;
    const here = ride.shownAt(followed);
    const ahead = ride.shownAt(followed, 8);
    // It looks a little into a bend.
    this.cameraHeading = turnTowards(this.cameraHeading, ride.shownAt(followed, 3).heading, elapsedS * 5);
    const [lookEast, lookNorth] = [Math.cos(this.cameraHeading), Math.sin(this.cameraHeading)];
    const rush = Math.min(1, Math.max(0, (followed.speedMps - CALM_MPS) / (FAST_MPS - CALM_MPS)));
    this.rush += (rush - this.rush) * (1 - Math.exp(-elapsedS * 1.2));
    const { east, north } = beside({ ...here, heading: this.cameraHeading }, this.offsetOf(followed));
    this.cameraPercent ??= here.gradientPercent;
    this.cameraPercent += (here.gradientPercent - this.cameraPercent) * (1 - Math.exp(-elapsedS / SLOPE_S));
    const { behindM, aboveM, aside, follows, wide } = slopeView(this.cameraPercent);
    this.camera.fov = wide + WIDER * this.rush;
    this.camera.updateProjectionMatrix();
    // To the side where the rest of the road is.
    const from = this.cameraHeading - aside * ride.road.side;
    const [cameraEast, cameraNorth] = [east - behindM * Math.cos(from), north - behindM * Math.sin(from)];
    // Never in the ground beside a bend. In a tunnel the land is above the road, and the camera stays inside.
    const inTunnel = [2, 0, -behindM, -behindM - 4].some((m) => this.world.isInTunnel(ride.shownDistanceM(followed) + m));
    const landM = inTunnel ? -Infinity : this.world.land.heightAt(cameraEast, cameraNorth) + CAMERA_CLEAR_M;
    this.camera.position.set(cameraEast, Math.max(here.height + aboveM, landM), -cameraNorth);
    this.camera.lookAt(east + 8 * lookEast, here.height + 0.75 + (ahead.height - here.height) * follows, -(north + 8 * lookNorth));
    this.camera.updateMatrixWorld();
    this.landscape.update(this.camera, elapsedS);
    const sun = (this.shownSun = this.sunNow);
    const weather = this.changeWeather(passedS);
    const daylight = overcast(daylightAt(sun), weather.clouds);
    LIT.value = daylight.lamps;
    mirrorSky(daylight);
    this.landscape.streetLamps.light(daylight.lamps);
    shineStreetLamps(daylight.lamps > 0 ? this.landscape.lampHeads : [], this.camera);
    this.riders[0]!.model.setLamps(daylight.lamps, this.camera.matrixWorldInverse);
    this.lightAround(daylight, { east: here.east + this.detail.shadowM * 0.6 * lookEast, north: here.north + this.detail.shadowM * 0.6 * lookNorth, height: here.height });
    if (this.fog instanceof FogExp2) this.fog.density = CLEAR_AIR * (1 + (RAIN_HAZE - 1) * weather.falling);
    this.smoke?.update(daylight, CLEAR_AIR * (1 + (RAIN_HAZE - 1) * weather.falling), passedS);
    this.outside += ((this.world.isInTunnel(followed.position.distanceM) ? 0 : 1) - this.outside) * (1 - Math.exp(-elapsedS * 5));
    this.snowPart = Math.min(1, Math.max(0, (here.height - this.snowFromM + 90) / 180));
    const seen = daylight.haze.clone().lerp(daylight.above, 0.5).multiplyScalar(1.15);
    this.precipitation.update(this.camera, weather.falling * this.outside, this.snowPart, seen, this.renderer.domElement.height, passedS);
    const picture = () => this.drawPicture(daylight, (-sun.towards * Math.PI) / 180, elapsedS);
    if (!this.isWarm) {
      // A graphics card needs a moment for each kind of surface that is new to it. Now nobody sees that: the real picture goes over it.
      this.isWarm = true;
      const hideSamples = this.landscape.showSamples();
      const hideFalling = this.precipitation.showAnyway();
      picture();
      hideSamples();
      hideFalling();
    }
    picture();
    if (this.detail.hasBlur) this.blur.draw(this.renderer, this.rush);
  }

  private drawPicture(daylight: Daylight, sunTurn: number, elapsedS: number): void {
    this.drawShadows();
    this.sky.prepare(this.renderer, daylight, elapsedS);
    this.lens?.open(this.renderer);
    this.renderer.clear();
    useLayer(this.renderer, "sky");
    this.sky.draw(this.renderer, this.camera, daylight, sunTurn, elapsedS);
    useLayer(this.renderer, "farLand");
    this.farLand?.draw(this.renderer, this.camera, VIEW_M, daylight.from);
    this.lens?.focus();
    useLayer(this.renderer, "landscape");
    this.renderer.render(this.scene, this.camera);
    useLayer(this.renderer, "all");
    this.lens?.show(this.renderer, this.camera);
  }

  /**
   * Before anything else. Three.js would do it halfway through the picture, and a graphics card then has to put the large
   * picture away and take it back. It only can while it draws something, so it draws an empty scene.
   */
  private drawShadows(): void {
    const { scene, camera, renderer, sun, nothing } = this;
    scene.updateMatrixWorld();
    nothing.onAfterRender = () => {
      renderer.shadowMap.needsUpdate = true;
      renderer.shadowMap.render([sun], scene, camera);
    };
    renderer.render(nothing, camera);
  }

  private changeWeather(passedS: number): Weather {
    const goal = weatherAt(this.weatherChoice, this.weatherSeed, this.ride.elapsedS);
    const step = passedS / WEATHER_S;
    const shown = this.shownWeather;
    for (const name of ["clouds", "falling", "wet", "white"] as const) shown[name] += Math.max(-step, Math.min(step, goal[name] - shown[name]));
    this.snowFromM += (this.snowLineM - this.snowFromM) * (1 - Math.exp(-passedS * 0.7));
    OUTSIDE.wetness.value = shown.wet;
    OUTSIDE.whiteness.value = shown.white;
    OUTSIDE.snowFromM.value = this.snowFromM;
    return shown;
  }

  /** Gives the world the light of this time of day, and moves the sun or moon along with the rider. */
  private lightAround({ from, light, lightPower, above, below, aroundPower, haze }: Daylight, { east, north, height }: Omit<RoadPoint, "heading" | "gradientPercent">): void {
    const pixelM = (2 * this.detail.shadowM) / this.detail.shadowPixels;
    this.sun.color.copy(light);
    this.sun.intensity = lightPower;
    this.around.color.copy(above);
    this.around.groundColor.copy(below);
    this.around.intensity = aroundPower;
    this.fog.color.copy(haze);
    // It moves in whole shadow pixels, or the shadows' edges would shimmer. They are counted from close by, because the
    // sun turns: from far away, that would shift them a lot.
    const place = new Vector3(east, height, -north);
    if (this.anchor.distanceTo(place) > ANCHOR_M) this.anchor.copy(place);
    const fromSun = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(from, new Vector3(), UP));
    place.sub(this.anchor).applyQuaternion(fromSun.clone().invert());
    place.set(Math.round(place.x / pixelM) * pixelM, Math.round(place.y / pixelM) * pixelM, place.z).applyQuaternion(fromSun).add(this.anchor);
    this.sun.target.position.copy(place);
    this.sun.position.copy(place).addScaledVector(from, 300);
  }
}

/** Goes part of the short way from one direction to another. */
function turnTowards(from: number, to: number, speed: number): number {
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + turn * (1 - Math.exp(-speed));
}

const beside = ({ east, north, heading }: RoadPoint, rightM: number) => ({
  east: east + Math.sin(heading) * rightM, north: north - Math.cos(heading) * rightM,
});
