// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ConnectionState, Trainer, TrainerReading } from "../../core/trainer.ts";

const STEP_MS = 250; // a real trainer also reports about 4 times a second
const RESPONSE_MS = 500; // time to cover about two thirds of a change

const MOST_W = 800; // enough for a sprint
const [USUAL_RPM, SLOWEST_RPM, FASTEST_RPM] = [85, 40, 130]; // slower than that, a rider stops

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * A pretend trainer with a pretend rider, for use without hardware.
 * The rider's response to a hill is a rough guess, not the game's physics.
 */
export class SimulatedTrainer implements Trainer {
  readonly name = "Simulated trainer";
  readonly capabilities = { targetPower: true, resistance: false, simulation: true };
  state: ConnectionState = "disconnected";

  /** What the rider does on a flat road. */
  private riderPowerW = 150;
  private riderCadenceRpm = USUAL_RPM;
  /** Once somebody chooses the power or cadence, hills do not change it any more. */
  private isPowerChosen = false;
  private isCadenceChosen = false;

  private load: { gradient: number } | { watts: number } = { gradient: 0 };
  private powerW = 0;
  private cadenceRpm = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readingListeners = new Set<(r: TrainerReading) => void>();
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private random: () => number;

  /** `random` returns 0 to 1, and can be replaced in tests. */
  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  async connect(): Promise<void> {
    if (this.state === "connected") return;
    this.load = { gradient: 0 };
    this.setState("connected");
    this.timer = setInterval(() => this.step(), STEP_MS);
  }

  async disconnect(): Promise<void> {
    clearInterval(this.timer);
    this.setState("disconnected");
  }

  async setTargetPower(watts: number): Promise<void> {
    this.checkConnected();
    this.load = { watts };
  }

  async setGradient(percent: number): Promise<void> {
    this.checkConnected();
    this.load = { gradient: percent };
  }

  async setResistance(): Promise<void> {
    throw new Error("The simulated trainer does not support resistance");
  }

  async release(): Promise<void> {
    await this.setGradient(0);
  }

  /** Whether a target power is set. Then the trainer decides the power, and not the rider. */
  get isHolding(): boolean {
    return "watts" in this.load;
  }

  /** What the rider is going to do. */
  get chosen(): { powerW: number; cadenceRpm: number } {
    const { powerW, cadenceRpm } = this.goal();
    return { powerW: Math.round(powerW), cadenceRpm: Math.round(cadenceRpm) };
  }

  /** Makes the pretend rider push harder or easier than now. Has no effect while a target power is set. */
  changeRiderPower(watts: number): void {
    if (this.isHolding) return;
    if (this.riderCadenceRpm === 0 && watts > 0) this.riderCadenceRpm = USUAL_RPM;
    // In whole tens, from what the rider does now on this hill.
    const now = Math.round(this.goal().powerW / 10) * 10;
    this.riderPowerW = clamp(now + watts, 0, MOST_W);
    this.isPowerChosen = true;
  }

  changeRiderCadence(rpm: number): void {
    const now = Math.round(this.goal().cadenceRpm / 5) * 5;
    const wanted = Math.min(FASTEST_RPM, now + rpm);
    this.riderCadenceRpm = wanted >= SLOWEST_RPM ? wanted : rpm > 0 ? SLOWEST_RPM : 0;
    this.isCadenceChosen = true;
  }

  onReading(cb: (r: TrainerReading) => void): () => void {
    this.readingListeners.add(cb);
    return () => this.readingListeners.delete(cb);
  }

  onStateChange(cb: (s: ConnectionState) => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  private step(): void {
    const goal = this.goal();
    const part = 1 - Math.exp(-STEP_MS / RESPONSE_MS);
    this.powerW += (goal.powerW - this.powerW) * part;
    this.cadenceRpm += (goal.cadenceRpm - this.cadenceRpm) * part;

    const reading: TrainerReading = {
      timestamp: Date.now(),
      powerW: this.vary(this.powerW, 3),
      cadenceRpm: this.vary(this.cadenceRpm, 1),
    };
    for (const cb of this.readingListeners) cb(reading);
  }

  /** Where power and cadence are heading. Each 1 % uphill costs 20 W more and 1.5 rpm, unless the rider chose something else. */
  private goal(): { powerW: number; cadenceRpm: number } {
    if (this.riderCadenceRpm === 0) return { powerW: 0, cadenceRpm: 0 };
    if ("watts" in this.load) return { powerW: this.load.watts, cadenceRpm: this.riderCadenceRpm };
    const { gradient } = this.load;
    return {
      powerW: this.isPowerChosen ? this.riderPowerW : Math.max(0, this.riderPowerW + gradient * 20),
      cadenceRpm: this.isCadenceChosen ? this.riderCadenceRpm : Math.max(0, this.riderCadenceRpm - Math.max(0, gradient) * 1.5),
    };
  }

  /** Adds a slight random variation, but none at a standstill. */
  private vary(value: number, amount: number): number {
    if (value < 1) return 0;
    return Math.max(0, Math.round(value + (this.random() * 2 - 1) * amount));
  }

  private checkConnected(): void {
    if (this.state !== "connected") throw new Error("The trainer is not connected");
  }

  private setState(state: ConnectionState): void {
    this.state = state;
    for (const cb of this.stateListeners) cb(state);
  }
}
