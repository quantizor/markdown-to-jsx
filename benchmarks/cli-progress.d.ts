declare module 'cli-progress' {
  interface Preset {
    barCompleteChar: string
    barIncompleteChar: string
    format: string
  }

  interface SingleBarOptions {
    clearOnComplete?: boolean
  }

  class SingleBar {
    constructor(options: SingleBarOptions, preset: Preset)
    start(total: number, startValue: number): void
    stop(): void
    update(value: number): void
  }

  const cliProgress: {
    Presets: { shades_classic: Preset }
    SingleBar: typeof SingleBar
  }

  export default cliProgress
}
