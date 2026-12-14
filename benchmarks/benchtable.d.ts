declare module 'benchtable' {
  import Benchmark = require('benchmark')

  interface Table {
    push: (item: Record<string, string[]>) => void
    toString: () => string
  }

  interface BenchTableOptions extends Benchmark.Options {
    isTransposed?: boolean
  }

  export default class BenchTable extends Benchmark.Suite {
    _counter: number
    _functionNames: string[]
    _functionOptions: Benchmark.Options[]
    _functions: unknown[]
    _inputNames: string[]
    _inputs: unknown[][]
    _mappings: unknown[]
    _results: Record<string, Benchmark[]>
    _transposed: boolean
    table: Table

    constructor(name?: string, options?: BenchTableOptions)

    addFunction<Args extends unknown[]>(
      name: string,
      fun: (...args: Args) => unknown,
      options?: Benchmark.Options
    ): this

    addInput<Args extends unknown[]>(name: string, input: Args): this
  }
}
