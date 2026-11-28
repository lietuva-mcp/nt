import { ToolError } from '#errors/tool-error'

/**
 * A unique number (unikalus Nr.) asked for, as a person's documents write it: the open data leaves them out, and
 * lists each building and plot under an id of its own that no document carries, so none can be looked up by one.
 */
export class UniqueNumberError extends ToolError {
  override name = 'UniqueNumberError'
  constructor(number: string) {
    super(
      `${number} is a unique number (unikalus Nr.); the register's open data does not publish unique numbers, ` +
        "nor any address, so it cannot be looked up here. These tools take the open data's own id, such as " +
        '64734229290313.',
    )
  }
}
