import { ToolError } from '#errors/tool-error'

/** The API answered with a bot check: a refusal, never solved, worked around or retried. */
export class ChallengedError extends ToolError {
  override name = 'ChallengedError'
  constructor(status: number) {
    super(
      `the register's API answered HTTP ${status} with a bot check; it refuses scripted visitors, so it was not ` +
        'read and the request is not retried',
    )
  }
}
