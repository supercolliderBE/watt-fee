// SPDX-License-Identifier: AGPL-3.0-or-later
import { LIMITS } from "../core/trainer.ts";
import { daysAgo, findRide, LEVELS, nextRide, ridesOf, testFor, type TrainingCollection, type TrainingNow, type TrainingRide } from "../core/workout/collection.ts";
import { highestFtp, isFtpTest } from "../core/workout/ftp-test.ts";
import { durationOf, FTP_W, LONGEST_WORKOUT_NAME, needsFtp, WorkoutProblem, type Workout } from "../core/workout/workout.ts";
import { reasonOf } from "./connect-error.ts";
import { showFtpResult, showFtpTest, type FtpResult } from "./ftp-test.ts";
import { HEALTH } from "./health.ts";
import { addBack, addPart, clock } from "./ride-screen.ts";
import { workoutGraph } from "./workout-graph.ts";

interface Actions {
  /** Makes a program of a file. Saves nothing yet. */
  read(file: File): Promise<Workout>;
  save(workout: Workout): void;
  remove(workout: Workout): void;
  ftpW(): number | undefined;
  saveFtp(ftpW: number): void;
  riderKg: number;
  /** The rides of collections that are done. */
  done(): ReadonlySet<string>;
  setDone(rideIds: string[], isDone: boolean): void;
  /** The training that the rider follows. */
  training(): TrainingNow | undefined;
  /** Follows a collection from now on, or none. */
  follow(of: TrainingCollection | undefined): void;
  /** Whether there is a ride already. Before it, a program is only chosen. */
  isRiding(): boolean;
  /** The program that the rider is doing, or chose. */
  current(): Workout | undefined;
  /** `ftpW` is absent if the program does not need it. */
  start(workout: Workout, ftpW: number | undefined): void;
  stop(): void;
  chooseRoute(): void;
}

type Tab = "Collections" | "My programs";

/** Lets the rider choose training from a collection, or add, choose and stop their own programs. Returns functions that open it, and show the result of an FTP test. */
export function showWorkoutMenu(panel: HTMLElement, own: Workout[], collections: TrainingCollection[], routeName: () => string, actions: Actions): { open(): void; showResult(test: Workout, result: FtpResult, chosen: () => void): void } {
  const body = addPart(panel, "");
  const add = (parent: HTMLElement, tag: string, text = "", className = "") => {
    const part = addPart(parent, className, tag);
    part.textContent = text; // never as HTML: names come from files
    return part;
  };
  const picker = document.createElement("input");
  Object.assign(picker, { type: "file", accept: ".zwo,.erg,.mrc,.fit" });

  const isCurrent = ({ id }: { id: string }) => actions.current()?.id.split(":")[0] === id.split(":")[0];
  const doing = () => (actions.isRiding() ? "You are doing this" : "Chosen");
  const describe = (parent: HTMLElement, workout: Workout, mark = "") => {
    add(parent, "b", mark + workout.name);
    add(parent, "span", [`${clock(durationOf(workout))}`, `${workout.steps.length} steps`, isCurrent(workout) ? doing() : ""].filter(Boolean).join(" · "));
    add(parent, "div").innerHTML = workoutGraph(workout, highestFtp(workout) ?? actions.ftpW());
  };

  const showTabs = (chosen: Tab, message: string) => {
    body.replaceChildren();
    const tabs = add(body, "div", "", "tabs");
    for (const [name, show] of [["Collections", () => showCollections()], ["My programs", () => showOwn()]] as const) {
      const tab = add(tabs, "button", name);
      tab.setAttribute("aria-pressed", String(name === chosen));
      tab.addEventListener("click", show);
    }
    return add(body, "p", message, "message");
  };

  /** What a collection asks of a rider, with its level in a word and a colour. */
  const describeCollection = (parent: HTMLElement, of: TrainingCollection) => {
    const rides = ridesOf(of);
    const minutes = rides.flatMap(({ workout }) => (workout ? [Math.round(durationOf(workout) / 60)] : []));
    const done = rides.filter(({ id }) => actions.done().has(id)).length;
    parent.classList.add("training", of.level);
    const title = add(parent, "div", "", "training-title");
    add(title, "b", of.name);
    add(title, "span", LEVELS[of.level], "level");
    add(parent, "span", `${of.weeks.length} weeks · ${Math.round(rides.length / of.weeks.length)} rides a week · ${Math.min(...minutes)} to ${Math.max(...minutes)} minutes`);
    if (done > 0) add(parent, "span", `${done} of ${rides.length} rides done`);
  };

  /** Changes which collection the rider follows. */
  const follow = (of: TrainingCollection | undefined, then: (message?: string) => void) => {
    try {
      actions.follow(of);
      then();
    } catch (error) {
      then(`This could not be saved: ${reasonOf(error)}`);
    }
  };

  /** The training that the rider follows: what they did, and what comes next. */
  const showTraining = ({ collection: of, done, count, last, next }: TrainingNow) => {
    const box = add(body, "section", "", `your-training training ${of.level}`);
    add(box, "span", "Your training", "caption");
    const title = add(box, "div", "", "training-title");
    add(title, "b", of.name);
    add(title, "span", LEVELS[of.level], "level");
    const bar = add(box, "div", "", "bar");
    add(bar, "div").style.width = `${(100 * done) / count}%`;
    add(box, "span", `${done} of ${count} rides done${next ? ` · Week ${next.week} of ${of.weeks.length}: ${of.weeks[next.week - 1]!.name}` : ""}`);
    if (last) add(box, "span", `✓ Last ride: ${last.ride.name}, ${daysAgo(last.atMs, Date.now())}`);
    if (next) {
      const { ride } = next;
      const item = add(box, "button", "", "choice next");
      add(item, "span", done > 0 ? "Next ride" : "First ride", "caption");
      if (ride.workout) describe(item, ride.workout);
      else {
        add(item, "b", ride.name);
        add(item, "span", "20 or 50 minutes");
      }
      add(item, "span", isCurrent(ride) ? "Go to this ride" : "Do this ride", "go");
      item.addEventListener("click", () => showRide(of, ride));
    } else add(box, "span", "You did it all! Choose what to do next below.");
    add(box, "button", "All rides of this training").addEventListener("click", () => showCollection(of));
  };

  const showCollections = (message = "") => {
    showTabs("Collections", message);
    const training = actions.training();
    if (training) showTraining(training);
    const test = add(body, "button", "", "choice wide");
    add(test, "b", "Find your FTP");
    add(test, "span", `A test of 20 or 50 minutes. Your FTP is ${actions.ftpW() ? `${actions.ftpW()} W` : "not set yet"}`);
    test.addEventListener("click", () => showTest((chosen) => showWorkout(chosen), "All collections", () => showCollections()));
    if (training) add(body, "h3", "Other collections");
    const list = add(body, "div", "", "stack");
    for (const of of collections) {
      if (of === training?.collection) continue;
      const item = add(list, "button", "", "choice");
      describeCollection(item, of);
      item.addEventListener("click", () => showCollection(of));
    }
    add(body, "p", "The watts always follow your FTP. The level tells how much time and how many hard efforts it asks.", "privacy");
  };

  const showCollection = (of: TrainingCollection, message = "") => {
    body.replaceChildren();
    describeCollection(add(body, "div", "", "choice"), of);
    add(body, "p", message, "message");
    add(body, "p", of.about, "privacy");
    const done = actions.done();
    const next = nextRide(of, done);
    const buttons = add(body, "div", "", "stack");
    const isFollowed = actions.training()?.collection === of;
    if (next) add(buttons, "button", `Next: ${next.name}`, "primary").addEventListener("click", () => showRide(of, next));
    else add(body, "p", "You have done them all. Well done!");
    of.weeks.forEach(({ name, rides }, index) => {
      const week = add(body, "details", "", "group") as HTMLDetailsElement;
      const count = rides.filter(({ id }) => done.has(id)).length;
      add(week, "summary", `Week ${index + 1}: ${name} (${count === rides.length ? "✓" : `${count} of ${rides.length}`})`);
      week.open = next !== undefined && rides.includes(next);
      const list = add(week, "div", "", "stack");
      for (const ride of rides) {
        const item = add(list, "button", "", "choice");
        const mark = done.has(ride.id) ? "✓ " : "";
        item.setAttribute("aria-current", String(isCurrent(ride)));
        if (ride.workout) describe(item, ride.workout, mark);
        else {
          add(item, "b", mark + ride.name);
          add(item, "span", `20 or 50 minutes${isCurrent(ride) ? ` · ${doing()}` : ""}`);
        }
        item.addEventListener("click", () => showRide(of, ride));
      }
    });
    const last = add(body, "div", "", "stack");
    if (isFollowed) add(last, "button", "Stop following this training").addEventListener("click", () => follow(undefined, (problem) => showCollections(problem ?? `You no longer follow ${of.name}. Your ticks are kept, so you can go on later.`)));
    else if (next) add(last, "button", "Make this my training").addEventListener("click", () => follow(of, showCollections));
    if (count(of, done) > 0) add(last, "button", "Start this collection again").addEventListener("click", () => showRestart(of));
    addBack(body, "All collections", () => showCollections());
  };

  const count = (of: TrainingCollection, done: ReadonlySet<string>) => ridesOf(of).filter(({ id }) => done.has(id)).length;

  /** Changes what is done, and tells the rider if that cannot be saved. */
  const mark = (of: TrainingCollection, rides: TrainingRide[], isDone: boolean) => {
    try {
      actions.setDone(rides.map(({ id }) => id), isDone);
      showCollection(of);
    } catch (error) {
      showCollection(of, `This could not be saved: ${reasonOf(error)}`);
    }
  };

  const showRestart = (of: TrainingCollection) => {
    body.replaceChildren();
    add(body, "p", `Start “${of.name}” again? This takes away all ticks. Your recorded rides stay.`);
    const buttons = add(body, "div", "", "stack");
    add(buttons, "button", "Yes, start again").addEventListener("click", () => mark(of, ridesOf(of), false));
    add(buttons, "button", "No, go back").addEventListener("click", () => showCollection(of));
  };

  const showTest = (start: (test: Workout) => void, backTo: string, back: () => void, about = "") => showFtpTest(body, { riderKg: actions.riderKg, ftpW: actions.ftpW() }, start, backTo, back, about);

  const showRide = (of: TrainingCollection, ride: TrainingRide) => {
    const current = actions.current();
    const { workout } = ride;
    const program = current && isCurrent(ride) ? current : workout;
    const buttons = program ? showWorkout(program) : showTest((test) => showWorkout(testFor(ride, test)), of.name, () => showCollection(of), ride.about);
    const isDone = actions.done().has(ride.id);
    const toggle = document.createElement("button");
    toggle.textContent = isDone ? "Mark as not done" : "Mark as done";
    toggle.addEventListener("click", () => mark(of, [ride], !isDone));
    buttons.append(toggle);
  };

  const showOwn = (message = "") => {
    const text = showTabs("My programs", message);
    const upload = add(body, "section", "", "upload");
    add(upload, "button", "Add a training program", "primary").addEventListener("click", () => picker.click());
    picker.onchange = () => {
      const file = picker.files?.[0];
      picker.value = ""; // so that the same file can be chosen again
      if (!file) return;
      actions.read(file).then((workout) => {
        actions.save(workout);
        own.push(workout);
        showWorkout(workout);
      }).catch((error: unknown) => (text.textContent = error instanceof WorkoutProblem ? error.message : `This file could not be used: ${reasonOf(error)}`));
    };
    add(upload, "p", "ZWO, ERG, MRC or FIT file. Your programs stay on this computer. They are not uploaded or shared.", "privacy");
    const help = add(upload, "details");
    add(help, "summary", "Where do I get a file?");
    const places = add(help, "ul");
    add(places, "li", "Intervals.icu: open a planned workout, click Download and choose one of the formats. All of them work, and ZWO keeps the most details.");
    add(places, "li", "Other training websites: look for export or download, for example for Zwift, Garmin or Wahoo.");
    if (own.length === 0) add(body, "p", "You have no training programs yet. In a program, the trainer holds the planned power for you, and the hills are only scenery.");
    const list = add(body, "div", "", "stack");
    for (const workout of own.toSorted((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))) {
      const item = add(list, "button", "", "choice");
      item.setAttribute("aria-current", String(workout === actions.current()));
      describe(item, workout);
      item.addEventListener("click", () => showWorkout(workout));
    }
  };

  /** Shows one program. Returns the place of its buttons. */
  const showWorkout = (workout: Workout): HTMLElement => {
    body.replaceChildren();
    describe(add(body, "div", "", "choice"), workout);
    const found = findRide(collections, workout.id);
    if (found?.ride.workout) add(body, "p", found.ride.about);
    const buttons = document.createElement("div");
    buttons.className = "stack";
    if (isCurrent(workout)) {
      add(buttons, "button", actions.isRiding() ? "Stop this program" : "Ride without it", "primary").addEventListener("click", () => {
        actions.stop();
        if (found) showRide(found.collection, found.ride);
        else showWorkout(workout);
      });
    } else {
      const ftp = document.createElement("input");
      Object.assign(ftp, { type: "number", min: FTP_W.min, max: FTP_W.max, step: 1, required: true, value: String(actions.ftpW() ?? "") });
      if (isFtpTest(workout) && needsFtp(workout)) add(body, "p", "For this test a good guess is enough: it only sets the warm-up.");
      if (needsFtp(workout)) {
        add(body, "label", "Your FTP in watts", "name").append(ftp);
        add(body, "p", "FTP is the power you can hold for about an hour. Every step is a part of it, so use the same number as on your training website. It is saved in your profile.", "privacy");
      } else if (!isFtpTest(workout)) add(body, "p", "The steps of this program are in watts, so they do not depend on your FTP.", "privacy");
      const limit = add(body, "p", "", "message");
      const highestW = () => Math.max(...workout.steps.map(({ power }) => (power ? Math.max(power.from, power.to) * (power.isWatts ? 1 : ftp.valueAsNumber || 0) : 0)));
      const showLimit = () => (limit.textContent = highestW() > LIMITS.powerW.max ? `Some steps are above ${LIMITS.powerW.max} W. For safety, the game goes no higher than that.` : "");
      ftp.addEventListener("input", showLimit);
      showLimit();
      if (workout.steps.some(({ power, isSteady }) => !power && !isSteady)) add(body, "p", "Some steps have no power in them. There the hills decide.");
      const start = (then?: () => void) => {
        if (needsFtp(workout) && !ftp.reportValidity()) return;
        actions.start(workout, needsFtp(workout) ? ftp.valueAsNumber : undefined);
        then?.();
      };
      add(buttons, "button", actions.isRiding() ? `Start on ${routeName()}` : "Choose this program", "primary").addEventListener("click", () => start());
      if (actions.isRiding()) add(buttons, "button", "Choose another route for it").addEventListener("click", () => start(actions.chooseRoute));
    }
    add(body, "p", `${HEALTH.training} ${HEALTH.stop}`, "privacy");
    body.append(buttons);
    if (own.includes(workout)) add(buttons, "button", "Delete this program", "delete").addEventListener("click", () => showDelete(workout));
    if (found) addBack(body, found.collection.name, () => showCollection(found.collection));
    else if (own.includes(workout)) addBack(body, "All programs", () => showOwn());
    else addBack(body, "All collections", () => showCollections());
    return buttons;
  };

  const showDelete = (workout: Workout) => {
    body.replaceChildren();
    add(body, "p", `Delete “${workout.name}”? This cannot be undone, but you can add the file again.`);
    const buttons = add(body, "div", "", "stack");
    add(buttons, "button", "Yes, delete it", "delete").addEventListener("click", () => {
      try {
        actions.remove(workout);
        own.splice(own.indexOf(workout), 1);
        showOwn();
      } catch (error) {
        showOwn(`The program could not be deleted: ${reasonOf(error)}`);
      }
    });
    add(buttons, "button", "No, keep it").addEventListener("click", () => showWorkout(workout));
  };

  return {
    open: () => {
      const current = actions.current();
      const found = current && findRide(collections, current.id);
      // The next ride of the training is shown with the training around it.
      if (found && found.ride !== actions.training()?.next?.ride) showRide(found.collection, found.ride);
      else if (current && !found) showWorkout(current);
      else showCollections();
    },
    showResult: (test, result, chosen) => {
      const found = findRide(collections, test.id);
      const goOn = (message = "") => {
        if (found) showCollection(found.collection, message);
        else showCollections(message);
        chosen();
      };
      showFtpResult(body, result, actions.ftpW(), () => {
        try {
          actions.saveFtp(result.ftpW);
          goOn(`Your FTP is now ${result.ftpW} W.`);
        } catch (error) {
          goOn(`Your FTP could not be saved: ${reasonOf(error)}`);
        }
      }, () => goOn());
    },
  };
}

export const cleanWorkoutName = (name: string) => name.trim().slice(0, LONGEST_WORKOUT_NAME) || "Training program";
