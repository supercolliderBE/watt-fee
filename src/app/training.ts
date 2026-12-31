// SPDX-License-Identifier: AGPL-3.0-or-later
import { LARGEST_WORKOUT_BYTES, readWorkoutFile } from "../adapters/files/workout-file.ts";
import type { SoundPlayer } from "../adapters/sound/sound-player.ts";
import type { BrowserStorage } from "../adapters/storage/browser-storage.ts";
import { picturesOf } from "../core/ride/prize.ts";
import type { Ride } from "../core/ride/ride.ts";
import { completes, findRide, findWorkout, nextRide, ridesOf, type TrainingNow, trainingNow } from "../core/workout/collection.ts";
import { TRAINING } from "../core/workout/collections/all.ts";
import { type FtpTestResult, highestFtp, isFtpTest, watchTest } from "../core/workout/ftp-test.ts";
import { type StageCue, StageCues } from "../core/workout/stage-cues.ts";
import { WorkoutRun } from "../core/workout/workout-run.ts";
import { needsFtp, WorkoutProblem, type Workout } from "../core/workout/workout.ts";
import type { showRideControls } from "../ui/ride-controls.ts";
import { showStageCue } from "../ui/stage-cue.ts";
import { cleanWorkoutName, showWorkoutMenu } from "../ui/workout-menu.ts";
import { describeStep, showWorkoutPanel } from "../ui/workout-panel.ts";
import type { treatsOf } from "../world/roadside.ts";
import type { Devices, Effort } from "./devices.ts";
import type { Feat } from "./party.ts";
import type { RideKeeper } from "./ride-keeper.ts";

interface Deps {
  controls: ReturnType<typeof showRideControls>;
  devices: Devices;
  keeper: RideKeeper;
  player: SoundPlayer;
  store: BrowserStorage;
  riderKg: number;
  log(line: string): void;
  /** Saves something that the ride does not depend on, and shares it. */
  trySaving(save: () => void): void;
  /** Puts what was changed in the shared folder. */
  share(): void;
  openRoutes(): void;
  routeName(): string;
}

/** What training needs of a ride. */
interface Riding {
  ride: Ride;
  snacks: ReturnType<typeof treatsOf>;
  party(feat: Feat, isOver: () => void): void;
}

/** A program that the rider is doing. */
interface Running {
  run: WorkoutRun;
  panel: ReturnType<typeof showWorkoutPanel>;
  cues: StageCues;
  cueCard: ReturnType<typeof showStageCue>;
  cue?: StageCue | undefined;
  test?: FtpTestResult;
}

/** The training programs: the menu, the one that is chosen before a ride, and the one that is going on during it. */
export class Training {
  private readonly deps: Deps;
  private readonly menu: ReturnType<typeof showWorkoutMenu>;
  /** Chosen before the ride. */
  private planned: { workout: Workout; ftpW: number | undefined } | undefined;
  private program: Running | undefined;
  /** Absent before the ride. */
  private riding: Riding | undefined;

  /** `idBefore` is the program to go on with, after the page started again. */
  constructor(deps: Deps, idBefore: string | undefined) {
    this.deps = deps;
    const { store, controls, share } = deps;
    const workouts = store.loadWorkouts();
    const before = workouts.find(({ id }) => id === idBefore) ?? findWorkout(TRAINING, idBefore);
    const ftpW = store.loadFtp();
    if (before && (ftpW || !needsFtp(before))) this.planned = { workout: before, ftpW };
    this.menu = showWorkoutMenu(controls.workoutMenu, workouts, TRAINING, deps.routeName, {
      read: async (file) => {
        if (file.size > LARGEST_WORKOUT_BYTES) throw new WorkoutProblem("This file is too large to be a training program.");
        const { name, steps, cues } = readWorkoutFile(new Uint8Array(await file.arrayBuffer()));
        return { id: crypto.randomUUID(), name: cleanWorkoutName(name ?? file.name.replace(/\.\w+$/, "")), steps, cues };
      },
      save: (workout) => {
        store.saveWorkout(workout);
        share();
      },
      remove: (workout) => {
        store.removeWorkout(workout.id);
        share();
        if (this.program?.run.workout === workout) this.stop();
        if (this.planned?.workout === workout) this.planned = undefined;
      },
      ftpW: () => store.loadFtp(),
      saveFtp: (ftpW) => {
        store.saveFtp(ftpW);
        share();
      },
      done: () => store.loadDone(),
      setDone: (ids, isDone) => {
        store.saveDone(ids, isDone);
        this.showNextRide();
        share();
      },
      training: () => this.now(),
      follow: (of) => {
        store.saveTrainingId(of?.id ?? "");
        this.showNextRide();
        share();
      },
      riderKg: deps.riderKg,
      isRiding: () => this.riding !== undefined,
      current: () => this.workout,
      start: (workout, ftpW) => {
        if (!this.riding) {
          this.planned = { workout, ftpW };
          if (ftpW) deps.trySaving(() => store.saveFtp(ftpW));
          return controls.show(undefined);
        }
        this.start(workout, ftpW);
        controls.show(deps.devices.current.trainer.state === "connected" ? undefined : "settings");
      },
      stop: () => {
        this.planned = undefined;
        this.stop();
      },
      chooseRoute: deps.openRoutes,
    });
    this.showNextRide();
  }

  /** The program that the rider is doing, or chose for the ride. */
  get workout(): Workout | undefined {
    return this.riding ? this.program?.run.workout : this.planned?.workout;
  }

  get isRunning(): boolean {
    return this.program !== undefined;
  }

  /** Whether the program waits until the rider pedals again. */
  get isWaiting(): boolean {
    return this.program?.run.isWaiting ?? false;
  }

  /** What the program asks of the trainer now. */
  get asks(): { targetW: number | undefined; isSteady: boolean; isTest: boolean } | undefined {
    const { program } = this;
    return program && { targetW: program.run.targetW, isSteady: program.run.step.step.isSteady ?? false, isTest: program.test !== undefined };
  }

  /** The training that the rider follows. */
  now(): TrainingNow | undefined {
    const { store } = this.deps;
    return trainingNow(TRAINING, store.loadTrainingId(), store.loadDoneAt());
  }

  openMenu(): void {
    this.menu.open();
  }

  /** Rides without a program after all. */
  forget(): void {
    this.planned = undefined;
  }

  /** The ride is there, so a program that was chosen for it starts. */
  begin(riding: Riding): void {
    this.riding = riding;
    if (this.planned) this.start(this.planned.workout, this.planned.ftpW);
  }

  /** Until the rider pedals again. */
  wait(): void {
    this.program?.run.wait();
  }

  /** Call for each picture, while the ride goes on. Returns what the rider finished, if this was the end of the program. */
  advance(elapsedS: number, { powerW, measuredW, cadenceRpm, trainerRpm }: Effort): { text: string; feat: Feat } | undefined {
    if (!this.program) return undefined;
    const { run, test } = this.program;
    run.advance(elapsedS, { powerW, cadenceRpm: trainerRpm ?? cadenceRpm });
    test?.add(elapsedS, measuredW);
    if (!run.isDone || test) return undefined;
    const done = this.tick(run.workout);
    this.stop();
    return done;
  }

  endTestIfOver(): void {
    if (this.program?.test?.isOver) this.endTest();
  }

  /** Shows how the program goes. It changes nothing on the trainer. */
  show(powerW: number | undefined, isPaused: boolean): void {
    if (!this.program) return;
    this.tellStage(this.program, isPaused);
    this.program.panel.update({ powerW, isPaused, note: this.program.test?.note });
  }

  /** Counts down to a new stage of the program, and says what it is. */
  private tellStage(running: Running, isPaused: boolean): void {
    const { player, devices } = this.deps;
    const cue = running.cues.update(isPaused || devices.current.hills.isReleased);
    running.cueCard.update(cue);
    const { cue: before } = running;
    running.cue = cue;
    if (cue?.kind === "count" && !(before?.kind === "count" && before.left === cue.left)) player.pop(cue.left);
    if (cue?.kind === "stage" && cue !== before) player.stage(cue.change === "harder" ? "up" : cue.change === "easier" ? "down" : "bell");
  }

  /** Tells in the menu what comes next. */
  private showNextRide(): void {
    const next = this.now()?.next;
    this.deps.controls.setNextRide(next ? `Next: ${next.ride.name}` : "");
  }

  private stop(): void {
    this.program?.panel.remove();
    this.program?.cueCard.remove();
    this.program = undefined;
    if (this.riding) this.riding.ride.isEndless = false;
  }

  private start(workout: Workout, ftpW: number | undefined): void {
    const { riding, deps: { store, keeper, log, trySaving } } = this;
    if (!riding) return;
    this.stop();
    const run = new WorkoutRun(workout, ftpW);
    keeper.workoutName = workout.name;
    const isTest = isFtpTest(workout);
    // The graph of a ramp test is drawn for the highest FTP it can find, or its last steps would look the same.
    const panel = showWorkoutPanel(document.querySelector<HTMLElement>(".effort")!, run, highestFtp(workout) ?? ftpW ?? store.loadFtp(), isTest ? () => this.endTest() : undefined);
    const cueCard = showStageCue(document.querySelector<HTMLElement>(".top")!, picturesOf(riding.snacks), (step) => describeStep(run, step));
    this.program = { run, panel, cues: new StageCues(run, Math.random), cueCard, ...(isTest && { test: watchTest(run) }) };
    riding.ride.isEndless = true;
    log(`Training program: ${workout.steps.length} steps, ${run.durationS} s, FTP ${ftpW ?? "not needed, in"} W`);
    trySaving(() => {
      if (ftpW) store.saveFtp(ftpW);
      const found = findRide(TRAINING, workout.id);
      if (found) store.saveTrainingId(found.collection.id); // who starts a ride of a collection, follows it
    });
    this.showNextRide();
  }

  /** Marks the program as done if it is a ride of a collection. Returns something to tell the rider about it, and what to celebrate. */
  private tick(workout: Workout): { text: string; feat: Feat } {
    const isTest = isFtpTest(workout);
    const found = findRide(TRAINING, workout.id);
    if (!found) return { text: "", feat: { occasion: isTest ? "test" : "ride", name: workout.name, isTest } };
    const completed = completes(found, this.deps.store.loadDone());
    const feat: Feat = {
      isTest, ...completed, ...(isTest && completed.occasion === "ride" && { occasion: "test" }), ...(completed.occasion === "collection" && { trophy: found.collection.trophy }),
    };
    this.deps.trySaving(() => this.deps.store.saveDone([found.ride.id], true));
    this.showNextRide();
    const rides = ridesOf(found.collection);
    const done = this.deps.store.loadDone();
    const count = rides.filter((ride) => done.has(ride.id)).length;
    const next = nextRide(found.collection, done);
    const text = count === rides.length ? ` You have done all ${count} rides of ${found.collection.name}!` : ` ${count} of ${rides.length} rides of ${found.collection.name} done.${next ? ` Next time: ${next.name}.` : ""}`;
    return { text, feat };
  }

  /** Makes the trainer easy, and shows what the test found. */
  private endTest(): void {
    const { riding, deps: { controls, devices, keeper, log } } = this;
    if (!riding || !this.program?.test) return;
    const { run, test: { result, hasStarted, what } } = this.program;
    const isLost = devices.current.trainer.state !== "connected";
    this.stop();
    if (!isLost) devices.current.hills.release();
    void keeper.keep(true);
    log(`FTP test ended after ${run.elapsedS.toFixed(0)} s: ${what} ${result?.measuredW ?? "-"} W, FTP ${result?.ftpW ?? "-"} W`);
    if (isLost) return controls.setMessage("The connection was lost, so the test has no result. Your FTP is not changed.");
    const easy = "The trainer is easy now. Pedal gently for a few minutes. Click Hills on when you want the hills back.";
    if (!result) {
      const why = !hasStarted ? "The test stopped in the warm-up" : highestFtp(run.workout) ? "There was no whole minute with measured power" : "The 20 minutes were not complete, or your power was not measured";
      return controls.setMessage(`${why}, so there is no result. Your FTP is not changed. ${easy}`);
    }
    const { text, feat } = this.tick(run.workout);
    controls.setMessage(easy + text);
    this.menu.showResult(run.workout, { ...result, what, isAtLeast: run.isDone && highestFtp(run.workout) !== undefined, isPretend: devices.isPretending }, () => {
      controls.show(undefined);
      riding.party(feat, () => controls.show("workouts"));
    });
    controls.show("workouts");
  }
}
