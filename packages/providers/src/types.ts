import type { Account, Episode, RendererState, ScriptOptions } from '@hanashi/contracts';

export interface TaskContext {
  id: string;
  signal: AbortSignal;
  progress: (message: string) => void;
}
export interface Writer {
  account(): Promise<Account>;
  login(): Promise<void>;
  generate(args: TaskContext & { options: ScriptOptions; image: Buffer }): Promise<Episode>;
}
export interface RenderReceipt {
  promptId: string;
  output: string;
  seed?: number;
}
// Only report a definite rejection or failed execution. Network errors and
// missing downloads may still have a successful render behind them.
export class RenderRejected extends Error {}

export interface RenderInput extends TaskContext {
  image: Buffer;
  change: string;
  guide?: Buffer;
  guides?: Buffer[];
  vary?: boolean;
  receipt?: RenderReceipt;
  onQueued?: (receipt: RenderReceipt) => Promise<void>;
}
export interface Renderer {
  rendererState(pair?: boolean): Promise<RendererState>;
  supportsMultiReference?(): Promise<boolean>;
  edit(input: RenderInput): Promise<string>;
}
