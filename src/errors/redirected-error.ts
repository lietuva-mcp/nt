import { ToolError } from '#errors/tool-error'

/** A redirect off the API's origin: following it would answer, as the register's, data nobody asked for. */
export class RedirectedError extends ToolError {
  override name = 'RedirectedError'
  constructor() {
    super(
      "the register's API redirected away from its own address, so the redirect was not followed",
    )
  }
}
